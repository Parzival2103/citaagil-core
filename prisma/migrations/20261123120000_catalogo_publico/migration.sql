-- Cotización rápida en la página pública (D-20, D-31): marca «público» en paquetes y servicios.
-- Aditiva: toda fila existente queda no pública, así que nada se publica solo al actualizar.
-- Sin cambios de datos. La versión anterior sigue funcionando sobre el esquema nuevo.

ALTER TABLE "packages" ADD COLUMN "is_public" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "services" ADD COLUMN "is_public" BOOLEAN NOT NULL DEFAULT false;
