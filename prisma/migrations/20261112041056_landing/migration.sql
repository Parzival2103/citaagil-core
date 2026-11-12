-- CreateTable
CREATE TABLE "landing" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "schema_version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "published_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "landing_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "landing" ADD CONSTRAINT "landing_single_row" CHECK (id = 1);
