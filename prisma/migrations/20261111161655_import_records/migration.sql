-- CreateTable
CREATE TABLE "import_records" (
    "id" TEXT NOT NULL,
    "source_system" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "import_records_entity_target_id_idx" ON "import_records"("entity", "target_id");

-- CreateIndex
CREATE UNIQUE INDEX "import_records_source_system_entity_source_key_key" ON "import_records"("source_system", "entity", "source_key");

-- I-10 (D-30): una clave de origen es histórica; no se borra ni se cambia.
CREATE FUNCTION forbid_import_record_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'import_records es histórico: no se borra ni se edita' USING ERRCODE = 'P0001';
END $$;
CREATE TRIGGER import_records_frozen BEFORE UPDATE OR DELETE ON "import_records"
  FOR EACH ROW EXECUTE FUNCTION forbid_import_record_change();
