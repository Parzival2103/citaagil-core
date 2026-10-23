-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ProofKind" AS ENUM ('IMAGE', 'PDF');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PaymentStatus" ADD VALUE 'PENDING_REVIEW';
ALTER TYPE "PaymentStatus" ADD VALUE 'REJECTED';

-- CreateTable
CREATE TABLE "payment_reviews" (
    "id" TEXT NOT NULL,
    "payment_id" TEXT NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "reason" TEXT,
    "by_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_proofs" (
    "id" TEXT NOT NULL,
    "payment_id" TEXT,
    "kind" "ProofKind" NOT NULL,
    "path" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "uploaded_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attached_at" TIMESTAMP(3),

    CONSTRAINT "payment_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_reviews_payment_id_key" ON "payment_reviews"("payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_proofs_payment_id_key" ON "payment_proofs"("payment_id");

-- CreateIndex
CREATE INDEX "payment_proofs_created_at_idx" ON "payment_proofs"("created_at");

-- CreateIndex
CREATE INDEX "payments_status_recorded_at_idx" ON "payments"("status", "recorded_at");

-- AddForeignKey
ALTER TABLE "payment_reviews" ADD CONSTRAINT "payment_reviews_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reviews" ADD CONSTRAINT "payment_reviews_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- I-03 / I-10 (V6a): SQL manual, no lo gestiona Prisma.
-- PostgreSQL no deja usar un valor de enum recién agregado en la misma transacción: por eso las
-- comparaciones con 'PENDING_REVIEW' / 'REJECTED' van como texto (::text) y se evalúan al ejecutar.

-- Transiciones de estado de un pago: PENDING_REVIEW → POSTED | REJECTED y POSTED → REVERSED.
CREATE OR REPLACE FUNCTION payments_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.event_id, NEW.amount, NEW.method, NEW.paid_at, NEW.recorded_at, NEW.reference, NEW.note, NEW.registered_by_id)
     IS DISTINCT FROM
     ROW(OLD.event_id, OLD.amount, OLD.method, OLD.paid_at, OLD.recorded_at, OLD.reference, OLD.note, OLD.registered_by_id) THEN
    RAISE EXCEPTION 'I-03: un pago no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status::text = 'PENDING_REVIEW' AND NEW.status::text IN ('POSTED', 'REJECTED'))
    OR (OLD.status::text = 'POSTED' AND NEW.status::text = 'REVERSED')
  ) THEN
    RAISE EXCEPTION 'I-03: transición de estado de un pago no permitida (% a %)', OLD.status, NEW.status
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

-- La revisión es un hecho histórico: el rechazo exige motivo.
ALTER TABLE "payment_reviews" ADD CONSTRAINT "payment_reviews_reason_required"
  CHECK ("decision"::text <> 'REJECTED' OR ("reason" IS NOT NULL AND length(btrim("reason")) >= 3));
CREATE TRIGGER payment_reviews_frozen BEFORE UPDATE OR DELETE ON "payment_reviews"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();

-- Comprobantes: en espera (payment_id nulo) se pueden borrar; al adjuntarse son históricos y solo
-- cambia `payment_id` / `attached_at`, una vez.
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_bytes_positive" CHECK ("bytes" > 0);

CREATE FUNCTION payment_proofs_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.payment_id IS NOT NULL THEN
      RAISE EXCEPTION 'I-10: un comprobante adjunto es histórico y no se borra' USING ERRCODE = 'P0001';
    END IF;
    RETURN OLD;
  END IF;
  IF ROW(NEW.id, NEW.kind, NEW.path, NEW.content_hash, NEW.bytes, NEW.uploaded_by_id, NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.kind, OLD.path, OLD.content_hash, OLD.bytes, OLD.uploaded_by_id, OLD.created_at) THEN
    RAISE EXCEPTION 'I-10: un comprobante no se edita' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.payment_id IS NOT NULL AND NEW.payment_id IS DISTINCT FROM OLD.payment_id THEN
    RAISE EXCEPTION 'I-10: un comprobante adjunto no se reasigna' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER payment_proofs_guard BEFORE UPDATE OR DELETE ON "payment_proofs"
  FOR EACH ROW EXECUTE FUNCTION payment_proofs_guard();
