-- CreateEnum
CREATE TYPE "MenuScheme" AS ENUM ('LIGHT', 'DARK');

-- AlterTable
ALTER TABLE "company" ADD COLUMN     "menu_scheme" "MenuScheme" NOT NULL DEFAULT 'LIGHT',
ADD COLUMN     "primary_color" TEXT NOT NULL DEFAULT '#1F4D3A';

-- AlterTable
ALTER TABLE "settings" ADD COLUMN     "enabled_modules" JSONB NOT NULL DEFAULT '{"commissions":true,"expenses":true,"notifications":true,"documents":true}';
