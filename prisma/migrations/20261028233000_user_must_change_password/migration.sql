-- La contraseña del alta es temporal: el primer acceso pide elegir otra.
ALTER TABLE "user" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
