-- Etapa del cliente (D-13, cambio aprobado 2026-11-15): se quita SEGUIMIENTO y todos los clientes
-- se recalculan a partir de sus eventos y abonos.

-- Postgres no permite quitar un valor de un enum: tipo nuevo, conversión de la columna y cambio de nombre.
-- USING no admite subconsultas, así que se pasa por texto, se recalcula y se convierte al tipo nuevo.
BEGIN;

CREATE TYPE "PipelineStage_new" AS ENUM ('CONTACTADO', 'COTIZADO', 'GANADO', 'PERDIDO');

ALTER TABLE "customers" ALTER COLUMN "pipeline_stage" DROP DEFAULT;
ALTER TABLE "customers" ALTER COLUMN "pipeline_stage" TYPE TEXT USING ("pipeline_stage"::TEXT);

UPDATE "customers" c
SET "pipeline_stage" = CASE
  -- GANADO: algún evento no cancelado con un abono que no esté rechazado, o confirmado/realizado.
  WHEN EXISTS (
    SELECT 1 FROM "events" e
    WHERE e."customer_id" = c."id"
      AND e."status" <> 'CANCELLED'
      AND (
        e."status" IN ('CONFIRMED', 'COMPLETED')
        OR EXISTS (
          SELECT 1 FROM "payments" p
          WHERE p."event_id" = e."id" AND p."status" <> 'REJECTED'
        )
      )
  ) THEN 'GANADO'
  -- PERDIDO: tiene eventos y todos están cancelados.
  WHEN EXISTS (SELECT 1 FROM "events" e WHERE e."customer_id" = c."id")
    AND NOT EXISTS (
      SELECT 1 FROM "events" e
      WHERE e."customer_id" = c."id" AND e."status" <> 'CANCELLED'
    ) THEN 'PERDIDO'
  -- COTIZADO: algún evento cotizado o apartado.
  WHEN EXISTS (
    SELECT 1 FROM "events" e
    WHERE e."customer_id" = c."id" AND e."status" IN ('QUOTED', 'HOLD')
  ) THEN 'COTIZADO'
  ELSE 'CONTACTADO'
END;

ALTER TABLE "customers"
  ALTER COLUMN "pipeline_stage" TYPE "PipelineStage_new" USING ("pipeline_stage"::"PipelineStage_new");
ALTER TABLE "customers" ALTER COLUMN "pipeline_stage" SET DEFAULT 'CONTACTADO';

DROP TYPE "PipelineStage";
ALTER TYPE "PipelineStage_new" RENAME TO "PipelineStage";

COMMIT;
