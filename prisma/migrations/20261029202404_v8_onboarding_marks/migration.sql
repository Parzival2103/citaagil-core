-- AlterTable
ALTER TABLE "company" ADD COLUMN     "onboarding_confirmed_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "settings" ADD COLUMN     "policies_confirmed_at" TIMESTAMP(3);

-- Las instalaciones que ya operan (hay un salón activo) no deben caer en el asistente.
UPDATE "company" SET "onboarding_confirmed_at" = NOW()
  WHERE EXISTS (SELECT 1 FROM "venues" WHERE "archived_at" IS NULL);
UPDATE "settings" SET "policies_confirmed_at" = NOW()
  WHERE EXISTS (SELECT 1 FROM "venues" WHERE "archived_at" IS NULL);
