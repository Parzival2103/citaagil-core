-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('CONTRACT', 'RECEIPT', 'STATEMENT');

-- CreateEnum
CREATE TYPE "RenderStatus" AS ENUM ('PENDING', 'READY', 'FAILED', 'MISSING');

-- AlterTable
ALTER TABLE "company" ADD COLUMN     "logo_sha256" TEXT;

-- AlterTable
ALTER TABLE "settings" ALTER COLUMN "auto_issue_contract" SET DEFAULT true;

-- CreateTable
CREATE TABLE "document_templates" (
    "id" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "version" INTEGER NOT NULL,
    "layout_version" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "active_kind" "DocumentKind",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMP(3),

    CONSTRAINT "document_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issued_documents" (
    "id" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "event_id" TEXT NOT NULL,
    "payment_id" TEXT,
    "template_id" TEXT NOT NULL,
    "template_version" INTEGER NOT NULL,
    "layout_version" INTEGER NOT NULL,
    "data_snapshot" JSONB NOT NULL,
    "folio" TEXT NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issued_by_id" TEXT NOT NULL,
    "supersedes_id" TEXT,
    "reason" TEXT,
    "original_of" TEXT,
    "render_status" "RenderStatus" NOT NULL DEFAULT 'PENDING',
    "render_attempts" INTEGER NOT NULL DEFAULT 0,
    "last_render_error" TEXT,
    "pdf_path" TEXT,
    "content_hash" TEXT,
    "ready_at" TIMESTAMP(3),

    CONSTRAINT "issued_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_templates_active_kind_key" ON "document_templates"("active_kind");

-- CreateIndex
CREATE UNIQUE INDEX "document_templates_kind_version_key" ON "document_templates"("kind", "version");

-- CreateIndex
CREATE UNIQUE INDEX "issued_documents_folio_key" ON "issued_documents"("folio");

-- CreateIndex
CREATE UNIQUE INDEX "issued_documents_supersedes_id_key" ON "issued_documents"("supersedes_id");

-- CreateIndex
CREATE UNIQUE INDEX "issued_documents_original_of_key" ON "issued_documents"("original_of");

-- CreateIndex
CREATE INDEX "issued_documents_event_id_idx" ON "issued_documents"("event_id");

-- CreateIndex
CREATE INDEX "issued_documents_render_status_idx" ON "issued_documents"("render_status");

-- AddForeignKey
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "document_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_supersedes_id_fkey" FOREIGN KEY ("supersedes_id") REFERENCES "issued_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- O-02 (decisión 3 de V4): contrato automático también en la fila existente.
UPDATE "settings" SET "auto_issue_contract" = true;

-- Folios por tipo (O-04). Pueden tener huecos (§8.2).
CREATE SEQUENCE doc_folio_contract_seq;
CREATE SEQUENCE doc_folio_receipt_seq;
CREATE SEQUENCE doc_folio_statement_seq;

-- Unicidad sin índices parciales (Prisma 7 no los modela): `active_kind` y `original_of` son únicos y
-- estos CHECK los atan a `is_active`, `kind`, `payment_id`, `event_id` y `supersedes_id`.
-- Un `=` contra NULL da UNKNOWN y PostgreSQL acepta el CHECK; `IS NOT NULL` cierra ese hueco.
ALTER TABLE "document_templates" ADD CONSTRAINT "document_templates_active_kind_matches"
  CHECK (
    (is_active AND active_kind IS NOT NULL AND active_kind = kind)
    OR (NOT is_active AND active_kind IS NULL)
  );
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_receipt_has_payment"
  CHECK ((kind = 'RECEIPT') = (payment_id IS NOT NULL));
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_original_of_matches"
  CHECK (
    (supersedes_id IS NOT NULL AND original_of IS NULL)
    OR (
      supersedes_id IS NULL
      AND kind = 'RECEIPT'
      AND original_of IS NOT NULL
      AND original_of = 'RECEIPT:' || payment_id
    )
    OR (
      supersedes_id IS NULL
      AND kind = 'CONTRACT'
      AND original_of IS NOT NULL
      AND original_of = 'CONTRACT:' || event_id
    )
    OR (supersedes_id IS NULL AND kind = 'STATEMENT' AND original_of IS NULL)
  );
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_render_attempts_nonneg"
  CHECK (render_attempts >= 0);

-- I-05 / I-10: plantillas y documentos emitidos no se editan ni se borran (SQL manual).
CREATE FUNCTION forbid_document_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'I-05: un documento o una plantilla no se borra' USING ERRCODE = 'P0001';
END $$;

CREATE FUNCTION document_templates_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.id, NEW.kind, NEW.version, NEW.layout_version, NEW.body, NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.kind, OLD.version, OLD.layout_version, OLD.body, OLD.created_at) THEN
    RAISE EXCEPTION 'I-05: una plantilla no se edita; se crea otra versión' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER document_templates_guard BEFORE UPDATE ON "document_templates"
  FOR EACH ROW EXECUTE FUNCTION document_templates_guard();
CREATE TRIGGER document_templates_no_delete BEFORE DELETE ON "document_templates"
  FOR EACH ROW EXECUTE FUNCTION forbid_document_delete();

CREATE FUNCTION issued_documents_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.id, NEW.kind, NEW.event_id, NEW.payment_id, NEW.template_id, NEW.template_version,
         NEW.layout_version, NEW.data_snapshot, NEW.folio, NEW.issued_at, NEW.issued_by_id,
         NEW.supersedes_id, NEW.reason, NEW.original_of)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.kind, OLD.event_id, OLD.payment_id, OLD.template_id, OLD.template_version,
         OLD.layout_version, OLD.data_snapshot, OLD.folio, OLD.issued_at, OLD.issued_by_id,
         OLD.supersedes_id, OLD.reason, OLD.original_of) THEN
    RAISE EXCEPTION 'I-05: un documento emitido no cambia; se emite otra versión' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER issued_documents_guard BEFORE UPDATE ON "issued_documents"
  FOR EACH ROW EXECUTE FUNCTION issued_documents_guard();
CREATE TRIGGER issued_documents_no_delete BEFORE DELETE ON "issued_documents"
  FOR EACH ROW EXECUTE FUNCTION forbid_document_delete();

-- Plantillas v1 (decisión 1 de V4: fijas). Texto con marcadores sobre layout fijo (§8.2).
INSERT INTO "document_templates" (id, kind, version, layout_version, body, is_active, active_kind)
VALUES
(gen_random_uuid()::text, 'RECEIPT', 1, 1,
$body$Recibimos de {{cliente.nombre}} la cantidad de {{recibo.importe}} ({{recibo.importeConLetra}}) como abono al evento del {{evento.fecha}} en {{evento.salon}}.$body$,
true, 'RECEIPT'),
(gen_random_uuid()::text, 'STATEMENT', 1, 1,
$body$Estado de cuenta del evento de {{cliente.nombre}} del {{evento.fecha}} en {{evento.salon}}. Importes en pesos mexicanos al {{documento.emitido}}.$body$,
true, 'STATEMENT'),
(gen_random_uuid()::text, 'CONTRACT', 1, 1,
$body$Contrato que celebran, por una parte, {{empresa.razonSocial}} (en adelante, "el Salón"), con domicilio en {{empresa.direccion}}, y por la otra, {{cliente.nombre}} (en adelante, "el Cliente"), con teléfono {{cliente.telefono}}.

PRIMERA. Objeto. El Salón pone a disposición del Cliente las instalaciones de {{evento.salon}} el {{evento.fecha}}, horario: {{evento.horario}}, para un evento de tipo {{evento.tipo}} con {{evento.asistentes}} asistentes.

SEGUNDA. Precio. El precio total contratado es de {{saldo.contratado}}, según el desglose de este documento. A la fecha de emisión el Cliente ha pagado {{saldo.cobrado}} y queda un pendiente de {{saldo.pendiente}}.

TERCERA. Anticipo y liquidación. El anticipo mínimo es de {{saldo.anticipoMinimo}}. El Cliente liquidará el pendiente a más tardar el {{saldo.liquidarAntesDel}}.

CUARTA. Cancelación. Si el Cliente cancela, el Salón podrá retener como cargo por cancelación hasta el total contratado, según lo acuerden las partes por escrito al cancelar. Lo pagado por encima de ese cargo se devolverá al Cliente.

QUINTA. Cambio de fecha. Cualquier cambio de fecha, horario o salón está sujeto a disponibilidad y se hará constar en una nueva versión de este contrato.

SEXTA. Responsabilidad. El Cliente responde por los daños que él o sus invitados causen a las instalaciones o al mobiliario durante el evento.

Atiende: {{evento.vendedor}}. Folio {{documento.folio}}, emitido el {{documento.emitido}}.$body$,
true, 'CONTRACT');
