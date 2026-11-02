-- AlterTable
ALTER TABLE "settings" ALTER COLUMN "deposit_rule_value" SET DEFAULT 2000,
ALTER COLUMN "settlement_days_before" SET DEFAULT 14,
ALTER COLUMN "seller_max_discount_bps" SET DEFAULT 500;
