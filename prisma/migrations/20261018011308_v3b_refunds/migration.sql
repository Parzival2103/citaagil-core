-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('POSTED', 'VOIDED');

-- CreateTable
CREATE TABLE "refunds" (
    "id" TEXT NOT NULL,
    "payment_id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "refunded_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,
    "by_id" TEXT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'POSTED',

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_voids" (
    "id" TEXT NOT NULL,
    "refund_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "by_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refund_voids_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "refunds_payment_id_idx" ON "refunds"("payment_id");

-- CreateIndex
CREATE INDEX "refunds_event_id_idx" ON "refunds"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "refund_voids_refund_id_key" ON "refund_voids"("refund_id");

-- AddForeignKey
ALTER TABLE "payment_reversals" ADD CONSTRAINT "payment_reversals_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_voids" ADD CONSTRAINT "refund_voids_refund_id_fkey" FOREIGN KEY ("refund_id") REFERENCES "refunds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_voids" ADD CONSTRAINT "refund_voids_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- I-03 / I-10: devoluciones inmutables (SQL manual).
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_amount_positive" CHECK ("amount" > 0);

CREATE FUNCTION refunds_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.payment_id, NEW.event_id, NEW.amount, NEW.method, NEW.refunded_at, NEW.recorded_at, NEW.reason, NEW.by_id)
     IS DISTINCT FROM
     ROW(OLD.payment_id, OLD.event_id, OLD.amount, OLD.method, OLD.refunded_at, OLD.recorded_at, OLD.reason, OLD.by_id) THEN
    RAISE EXCEPTION 'I-03: una devolución no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'POSTED' AND NEW.status = 'VOIDED') THEN
    RAISE EXCEPTION 'I-03: una devolución solo pasa de POSTED a VOIDED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER refunds_guard BEFORE UPDATE ON "refunds"
  FOR EACH ROW EXECUTE FUNCTION refunds_guard();
CREATE TRIGGER refunds_no_delete BEFORE DELETE ON "refunds"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
CREATE TRIGGER refund_voids_frozen BEFORE UPDATE OR DELETE ON "refund_voids"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
