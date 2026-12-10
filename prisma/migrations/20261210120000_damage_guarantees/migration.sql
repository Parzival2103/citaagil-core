-- D-38 / R-20: garantía de daños. Dinero en custodia; no entra al saldo del evento.
CREATE TYPE "GuaranteeStatus" AS ENUM ('PENDING_REVIEW', 'HELD', 'REJECTED', 'VOIDED');
CREATE TYPE "SettlementStatus" AS ENUM ('POSTED', 'VOIDED');

CREATE TABLE "damage_guarantees" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reference" TEXT,
    "note" TEXT,
    "registered_by_id" TEXT NOT NULL,
    "payment_id" TEXT,
    "status" "GuaranteeStatus" NOT NULL,

    CONSTRAINT "damage_guarantees_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "damage_guarantee_reviews" (
    "id" TEXT NOT NULL,
    "guarantee_id" TEXT NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "reason" TEXT,
    "by_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "damage_guarantee_reviews_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "damage_guarantee_voids" (
    "id" TEXT NOT NULL,
    "guarantee_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "by_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "damage_guarantee_voids_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "damage_guarantee_settlements" (
    "id" TEXT NOT NULL,
    "guarantee_id" TEXT NOT NULL,
    "retained_amount" BIGINT NOT NULL,
    "method" "PaymentMethod",
    "reason" TEXT,
    "settled_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "by_id" TEXT NOT NULL,
    "status" "SettlementStatus" NOT NULL DEFAULT 'POSTED',

    CONSTRAINT "damage_guarantee_settlements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "damage_guarantee_settlement_voids" (
    "id" TEXT NOT NULL,
    "settlement_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "by_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "damage_guarantee_settlement_voids_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "payment_proofs" ADD COLUMN "guarantee_id" TEXT;
ALTER TABLE "issued_documents" ADD COLUMN "guarantee_id" TEXT;

CREATE UNIQUE INDEX "damage_guarantees_payment_id_key" ON "damage_guarantees"("payment_id");
CREATE INDEX "damage_guarantees_event_id_idx" ON "damage_guarantees"("event_id");
CREATE INDEX "damage_guarantees_status_recorded_at_idx" ON "damage_guarantees"("status", "recorded_at");
CREATE UNIQUE INDEX "damage_guarantee_reviews_guarantee_id_key" ON "damage_guarantee_reviews"("guarantee_id");
CREATE UNIQUE INDEX "damage_guarantee_voids_guarantee_id_key" ON "damage_guarantee_voids"("guarantee_id");
CREATE INDEX "damage_guarantee_settlements_guarantee_id_idx" ON "damage_guarantee_settlements"("guarantee_id");
CREATE UNIQUE INDEX "damage_guarantee_settlement_voids_settlement_id_key" ON "damage_guarantee_settlement_voids"("settlement_id");
CREATE UNIQUE INDEX "payment_proofs_guarantee_id_key" ON "payment_proofs"("guarantee_id");

ALTER TABLE "damage_guarantees" ADD CONSTRAINT "damage_guarantees_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "damage_guarantees" ADD CONSTRAINT "damage_guarantees_registered_by_id_fkey" FOREIGN KEY ("registered_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "damage_guarantees" ADD CONSTRAINT "damage_guarantees_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "damage_guarantee_reviews" ADD CONSTRAINT "damage_guarantee_reviews_guarantee_id_fkey" FOREIGN KEY ("guarantee_id") REFERENCES "damage_guarantees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "damage_guarantee_reviews" ADD CONSTRAINT "damage_guarantee_reviews_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "damage_guarantee_voids" ADD CONSTRAINT "damage_guarantee_voids_guarantee_id_fkey" FOREIGN KEY ("guarantee_id") REFERENCES "damage_guarantees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "damage_guarantee_voids" ADD CONSTRAINT "damage_guarantee_voids_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "damage_guarantee_settlements" ADD CONSTRAINT "damage_guarantee_settlements_guarantee_id_fkey" FOREIGN KEY ("guarantee_id") REFERENCES "damage_guarantees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "damage_guarantee_settlements" ADD CONSTRAINT "damage_guarantee_settlements_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "damage_guarantee_settlement_voids" ADD CONSTRAINT "damage_guarantee_settlement_voids_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "damage_guarantee_settlements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "damage_guarantee_settlement_voids" ADD CONSTRAINT "damage_guarantee_settlement_voids_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_guarantee_id_fkey" FOREIGN KEY ("guarantee_id") REFERENCES "damage_guarantees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_guarantee_id_fkey" FOREIGN KEY ("guarantee_id") REFERENCES "damage_guarantees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- SQL manual: Prisma no gestiona lo que sigue.

-- Un ciclo vivo por evento y una resolución vigente por garantía.
CREATE UNIQUE INDEX "damage_guarantees_one_live_per_event" ON "damage_guarantees"("event_id")
  WHERE "status" IN ('PENDING_REVIEW', 'HELD');
CREATE UNIQUE INDEX "damage_guarantee_settlements_one_posted" ON "damage_guarantee_settlements"("guarantee_id")
  WHERE "status" = 'POSTED';

ALTER TABLE "damage_guarantees" ADD CONSTRAINT "damage_guarantees_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "damage_guarantee_settlements" ADD CONSTRAINT "damage_guarantee_settlements_retained_nonneg"
  CHECK ("retained_amount" >= 0);
ALTER TABLE "damage_guarantee_reviews" ADD CONSTRAINT "damage_guarantee_reviews_reason_required"
  CHECK ("decision"::text <> 'REJECTED' OR ("reason" IS NOT NULL AND length(btrim("reason")) >= 3));

-- I-03: la garantía no se edita; solo cambia de estado.
CREATE FUNCTION damage_guarantees_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.id, NEW.event_id, NEW.amount, NEW.method, NEW.received_at, NEW.recorded_at, NEW.reference, NEW.note, NEW.registered_by_id, NEW.payment_id)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.event_id, OLD.amount, OLD.method, OLD.received_at, OLD.recorded_at, OLD.reference, OLD.note, OLD.registered_by_id, OLD.payment_id) THEN
    RAISE EXCEPTION 'I-03: una garantía no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'PENDING_REVIEW' AND NEW.status IN ('HELD', 'REJECTED'))
    OR (OLD.status = 'HELD' AND NEW.status = 'VOIDED')
  ) THEN
    RAISE EXCEPTION 'I-03: transición de estado de una garantía no permitida (% a %)', OLD.status, NEW.status
      USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status = 'VOIDED' AND OLD.status <> 'VOIDED' AND EXISTS (
    SELECT 1 FROM damage_guarantee_settlements s WHERE s.guarantee_id = NEW.id AND s.status = 'POSTED'
  ) THEN
    RAISE EXCEPTION 'I-03: una garantía ya devuelta o retenida no se anula' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER damage_guarantees_guard BEFORE UPDATE ON "damage_guarantees"
  FOR EACH ROW EXECUTE FUNCTION damage_guarantees_guard();
CREATE TRIGGER damage_guarantees_no_delete BEFORE DELETE ON "damage_guarantees"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();

CREATE FUNCTION damage_guarantee_settlements_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  g damage_guarantees%ROWTYPE;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO g FROM damage_guarantees WHERE id = NEW.guarantee_id;
    IF g.status <> 'HELD' THEN
      RAISE EXCEPTION 'I-03: solo se resuelve una garantía en custodia' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.retained_amount > g.amount THEN
      RAISE EXCEPTION 'I-03: no se retiene más que el importe de la garantía' USING ERRCODE = 'P0001';
    END IF;
    IF (NEW.method IS NULL) <> (NEW.retained_amount = g.amount) THEN
      RAISE EXCEPTION 'I-03: el método va solo cuando se devuelve algo' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.retained_amount > 0 AND (NEW.reason IS NULL OR length(btrim(NEW.reason)) < 3) THEN
      RAISE EXCEPTION 'I-03: retener exige motivo' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;
  IF ROW(NEW.id, NEW.guarantee_id, NEW.retained_amount, NEW.method, NEW.reason, NEW.settled_at, NEW.recorded_at, NEW.by_id)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.guarantee_id, OLD.retained_amount, OLD.method, OLD.reason, OLD.settled_at, OLD.recorded_at, OLD.by_id) THEN
    RAISE EXCEPTION 'I-03: una resolución no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'POSTED' AND NEW.status = 'VOIDED') THEN
    RAISE EXCEPTION 'I-03: una resolución solo pasa de POSTED a VOIDED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER damage_guarantee_settlements_guard BEFORE INSERT OR UPDATE ON "damage_guarantee_settlements"
  FOR EACH ROW EXECUTE FUNCTION damage_guarantee_settlements_guard();
CREATE TRIGGER damage_guarantee_settlements_no_delete BEFORE DELETE ON "damage_guarantee_settlements"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();

CREATE TRIGGER damage_guarantee_reviews_frozen BEFORE UPDATE OR DELETE ON "damage_guarantee_reviews"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
CREATE TRIGGER damage_guarantee_voids_frozen BEFORE UPDATE OR DELETE ON "damage_guarantee_voids"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
CREATE TRIGGER damage_guarantee_settlement_voids_frozen BEFORE UPDATE OR DELETE ON "damage_guarantee_settlement_voids"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();

-- Comprobante: de un abono o de una garantía sola, nunca de ambos. Adjunto = histórico.
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_one_owner"
  CHECK (num_nonnulls("payment_id", "guarantee_id") <= 1);

CREATE OR REPLACE FUNCTION payment_proofs_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.payment_id IS NOT NULL OR OLD.guarantee_id IS NOT NULL THEN
      RAISE EXCEPTION 'I-10: un comprobante adjunto es histórico y no se borra' USING ERRCODE = 'P0001';
    END IF;
    RETURN OLD;
  END IF;
  IF ROW(NEW.id, NEW.kind, NEW.path, NEW.content_hash, NEW.bytes, NEW.uploaded_by_id, NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.kind, OLD.path, OLD.content_hash, OLD.bytes, OLD.uploaded_by_id, OLD.created_at) THEN
    RAISE EXCEPTION 'I-10: un comprobante no se edita' USING ERRCODE = 'P0001';
  END IF;
  IF (OLD.payment_id IS NOT NULL OR OLD.guarantee_id IS NOT NULL)
     AND ROW(NEW.payment_id, NEW.guarantee_id) IS DISTINCT FROM ROW(OLD.payment_id, OLD.guarantee_id) THEN
    RAISE EXCEPTION 'I-10: un comprobante adjunto no se reasigna' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

-- Recibo: de un abono (aunque lleve garantía) o de una garantía sola.
ALTER TABLE "issued_documents" DROP CONSTRAINT "issued_documents_receipt_has_payment";
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_receipt_has_payment"
  CHECK (
    num_nonnulls("payment_id", "guarantee_id") <= 1
    AND ("kind" = 'RECEIPT') = (num_nonnulls("payment_id", "guarantee_id") = 1)
  );
ALTER TABLE "issued_documents" DROP CONSTRAINT "issued_documents_original_of_matches";
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_original_of_matches"
  CHECK (
    (supersedes_id IS NOT NULL AND original_of IS NULL)
    OR (
      supersedes_id IS NULL
      AND kind = 'RECEIPT'
      AND original_of IS NOT NULL
      AND original_of = 'RECEIPT:' || COALESCE(payment_id, guarantee_id)
    )
    OR (
      supersedes_id IS NULL
      AND kind = 'CONTRACT'
      AND original_of IS NOT NULL
      AND original_of = 'CONTRACT:' || event_id
    )
    OR (supersedes_id IS NULL AND kind = 'STATEMENT' AND original_of IS NULL)
  );

CREATE OR REPLACE FUNCTION issued_documents_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.id, NEW.kind, NEW.event_id, NEW.payment_id, NEW.guarantee_id, NEW.template_id,
         NEW.template_version, NEW.layout_version, NEW.data_snapshot, NEW.folio, NEW.issued_at,
         NEW.issued_by_id, NEW.supersedes_id, NEW.reason, NEW.original_of)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.kind, OLD.event_id, OLD.payment_id, OLD.guarantee_id, OLD.template_id,
         OLD.template_version, OLD.layout_version, OLD.data_snapshot, OLD.folio, OLD.issued_at,
         OLD.issued_by_id, OLD.supersedes_id, OLD.reason, OLD.original_of) THEN
    RAISE EXCEPTION 'I-05: un documento emitido no cambia; se emite otra versión' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
