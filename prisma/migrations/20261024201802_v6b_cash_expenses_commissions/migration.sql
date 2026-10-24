-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('STAFF', 'EVENT_SUPPLIERS', 'MAINTENANCE', 'UTILITIES', 'SUPPLIES', 'RENT', 'ADVERTISING', 'OTHER');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('POSTED', 'VOIDED');

-- CreateEnum
CREATE TYPE "CommissionPaymentStatus" AS ENUM ('POSTED', 'VOIDED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "CommissionSourceType" ADD VALUE 'MANUAL';
ALTER TYPE "CommissionSourceType" ADD VALUE 'COMMISSION_PAYMENT';
ALTER TYPE "CommissionSourceType" ADD VALUE 'COMMISSION_PAYMENT_VOID';

-- DropForeignKey
ALTER TABLE "commission_entries" DROP CONSTRAINT "commission_entries_event_id_fkey";

-- AlterTable
ALTER TABLE "commission_entries" ALTER COLUMN "event_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "user" ALTER COLUMN "defaultCommissionBps" SET DEFAULT 1000;

-- CreateTable
CREATE TABLE "expenses" (
    "id" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "spent_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "venue_id" TEXT,
    "event_id" TEXT,
    "concept" TEXT NOT NULL,
    "supplier_name" TEXT,
    "note" TEXT,
    "by_id" TEXT NOT NULL,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'POSTED',

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_voids" (
    "id" TEXT NOT NULL,
    "expense_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "by_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_voids_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_payments" (
    "id" TEXT NOT NULL,
    "beneficiary_user_id" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "paid_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "by_id" TEXT NOT NULL,
    "status" "CommissionPaymentStatus" NOT NULL DEFAULT 'POSTED',

    CONSTRAINT "commission_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_payment_voids" (
    "id" TEXT NOT NULL,
    "commission_payment_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "by_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_payment_voids_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expenses_spent_at_idx" ON "expenses"("spent_at");

-- CreateIndex
CREATE INDEX "expenses_event_id_idx" ON "expenses"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "expense_voids_expense_id_key" ON "expense_voids"("expense_id");

-- CreateIndex
CREATE INDEX "expense_voids_at_idx" ON "expense_voids"("at");

-- CreateIndex
CREATE INDEX "commission_payments_paid_at_idx" ON "commission_payments"("paid_at");

-- CreateIndex
CREATE INDEX "commission_payments_beneficiary_user_id_idx" ON "commission_payments"("beneficiary_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "commission_payment_voids_commission_payment_id_key" ON "commission_payment_voids"("commission_payment_id");

-- CreateIndex
CREATE INDEX "commission_payment_voids_at_idx" ON "commission_payment_voids"("at");

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_event_id_venue_id_fkey" FOREIGN KEY ("event_id", "venue_id") REFERENCES "events"("id", "venue_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_voids" ADD CONSTRAINT "expense_voids_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_voids" ADD CONSTRAINT "expense_voids_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_payments" ADD CONSTRAINT "commission_payments_beneficiary_user_id_fkey" FOREIGN KEY ("beneficiary_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_payments" ADD CONSTRAINT "commission_payments_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_payment_voids" ADD CONSTRAINT "commission_payment_voids_commission_payment_id_fkey" FOREIGN KEY ("commission_payment_id") REFERENCES "commission_payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_payment_voids" ADD CONSTRAINT "commission_payment_voids_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_entries" ADD CONSTRAINT "commission_entries_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- I-03 / I-10 (V6b): SQL manual, no lo gestiona Prisma.
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_event_has_venue" CHECK ("event_id" IS NULL OR "venue_id" IS NOT NULL);
ALTER TABLE "commission_payments" ADD CONSTRAINT "commission_payments_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "commission_entries" ADD CONSTRAINT "commission_entries_event_required" CHECK (
  ("event_id" IS NULL) = ("source_type"::text IN ('COMMISSION_PAYMENT', 'COMMISSION_PAYMENT_VOID'))
);

CREATE INDEX "payment_reversals_at_idx" ON "payment_reversals"("at");
CREATE INDEX "refunds_refunded_at_idx" ON "refunds"("refunded_at");
CREATE INDEX "refund_voids_at_idx" ON "refund_voids"("at");
CREATE INDEX "payments_paid_at_idx" ON "payments"("paid_at");

CREATE FUNCTION expenses_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.amount, NEW.category, NEW.method, NEW.spent_at, NEW.recorded_at, NEW.venue_id, NEW.event_id, NEW.concept, NEW.supplier_name, NEW.note, NEW.by_id)
     IS DISTINCT FROM
     ROW(OLD.amount, OLD.category, OLD.method, OLD.spent_at, OLD.recorded_at, OLD.venue_id, OLD.event_id, OLD.concept, OLD.supplier_name, OLD.note, OLD.by_id) THEN
    RAISE EXCEPTION 'I-03: un gasto no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status::text = 'POSTED' AND NEW.status::text = 'VOIDED') THEN
    RAISE EXCEPTION 'I-03: un gasto solo pasa de POSTED a VOIDED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION commission_payments_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.beneficiary_user_id, NEW.amount, NEW.method, NEW.paid_at, NEW.recorded_at, NEW.note, NEW.by_id)
     IS DISTINCT FROM
     ROW(OLD.beneficiary_user_id, OLD.amount, OLD.method, OLD.paid_at, OLD.recorded_at, OLD.note, OLD.by_id) THEN
    RAISE EXCEPTION 'I-03: un pago de comisión no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status::text = 'POSTED' AND NEW.status::text = 'VOIDED') THEN
    RAISE EXCEPTION 'I-03: un pago de comisión solo pasa de POSTED a VOIDED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION forbid_void_fact_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'I-10: % es un hecho histórico y no se modifica', TG_TABLE_NAME
    USING ERRCODE = 'P0001';
END $$;

CREATE TRIGGER expenses_guard BEFORE UPDATE ON "expenses"
  FOR EACH ROW EXECUTE FUNCTION expenses_guard();
CREATE TRIGGER expenses_no_delete BEFORE DELETE ON "expenses"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
CREATE TRIGGER expense_voids_frozen BEFORE UPDATE OR DELETE ON "expense_voids"
  FOR EACH ROW EXECUTE FUNCTION forbid_void_fact_change();
CREATE TRIGGER commission_payments_guard BEFORE UPDATE ON "commission_payments"
  FOR EACH ROW EXECUTE FUNCTION commission_payments_guard();
CREATE TRIGGER commission_payments_no_delete BEFORE DELETE ON "commission_payments"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();
CREATE TRIGGER commission_payment_voids_frozen BEFORE UPDATE OR DELETE ON "commission_payment_voids"
  FOR EACH ROW EXECUTE FUNCTION forbid_void_fact_change();

CREATE VIEW cash_movements AS
SELECT 'PAYMENT'::text AS source, p.id AS source_id, 1 AS sign, p.amount AS amount,
       p.amount AS signed_amount, p.paid_at AS effective_at, p.recorded_at AS recorded_at,
       p.method::text AS method, e.venue_id, p.event_id, p.registered_by_id AS by_id,
       NULL::text AS category, NULL::text AS concept, NULL::text AS beneficiary_name,
       p.status::text AS fact_status
FROM payments p JOIN events e ON e.id = p.event_id
WHERE p.status::text IN ('POSTED', 'REVERSED')
UNION ALL
SELECT 'PAYMENT_REVERSAL', r.id, -1, p.amount, -p.amount, r.at, r.at, p.method::text,
       e.venue_id, p.event_id, r.by_id, NULL, NULL, NULL, 'POSTED'
FROM payment_reversals r
JOIN payments p ON p.id = r.payment_id
JOIN events e ON e.id = p.event_id
UNION ALL
SELECT 'REFUND', f.id, -1, f.amount, -f.amount, f.refunded_at, f.recorded_at, f.method::text,
       e.venue_id, f.event_id, f.by_id, NULL, NULL, NULL, f.status::text
FROM refunds f JOIN events e ON e.id = f.event_id
WHERE f.status::text IN ('POSTED', 'VOIDED')
UNION ALL
SELECT 'REFUND_VOID', v.id, 1, f.amount, f.amount, v.at, v.at, f.method::text,
       e.venue_id, f.event_id, v.by_id, NULL, NULL, NULL, 'POSTED'
FROM refund_voids v
JOIN refunds f ON f.id = v.refund_id
JOIN events e ON e.id = f.event_id
UNION ALL
SELECT 'EXPENSE', x.id, -1, x.amount, -x.amount, x.spent_at, x.recorded_at, x.method::text,
       x.venue_id, x.event_id, x.by_id, x.category::text, x.concept, NULL, x.status::text
FROM expenses x
WHERE x.status::text IN ('POSTED', 'VOIDED')
UNION ALL
SELECT 'EXPENSE_VOID', v.id, 1, x.amount, x.amount, v.at, v.at, x.method::text,
       x.venue_id, x.event_id, v.by_id, x.category::text, x.concept, NULL, 'POSTED'
FROM expense_voids v JOIN expenses x ON x.id = v.expense_id
UNION ALL
SELECT 'COMMISSION_PAYMENT', c.id, -1, c.amount, -c.amount, c.paid_at, c.recorded_at, c.method::text,
       NULL, NULL, c.by_id, NULL, NULL, u.name, c.status::text
FROM commission_payments c JOIN "user" u ON u.id = c.beneficiary_user_id
WHERE c.status::text IN ('POSTED', 'VOIDED')
UNION ALL
SELECT 'COMMISSION_PAYMENT_VOID', v.id, 1, c.amount, c.amount, v.at, v.at, c.method::text,
       NULL, NULL, v.by_id, NULL, NULL, u.name, 'POSTED'
FROM commission_payment_voids v
JOIN commission_payments c ON c.id = v.commission_payment_id
JOIN "user" u ON u.id = c.beneficiary_user_id;
