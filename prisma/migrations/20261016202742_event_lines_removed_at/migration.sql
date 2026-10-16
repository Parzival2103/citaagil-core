-- AlterTable
ALTER TABLE "event_lines" ADD COLUMN     "removed_at" TIMESTAMP(3),
ADD COLUMN     "removed_by_id" TEXT;
