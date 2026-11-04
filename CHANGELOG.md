# Cambios de Cita Ágil

Una sección por versión, la más nueva arriba. Regla del número (diseño V9 §1):
PARCHE = arreglos sin migración · MENOR = funciones nuevas o cualquier migración · MAYOR = la actualización pide un paso manual del operador.

## 1.0.0 — sin publicar (poner la fecha al publicar)

### Para el operador

- Primera versión publicada en `ghcr.io`. Instalar con `scripts/ops/install.sh`.

### Cambios

- Todo lo entregado hasta V9 (ver `docs/status.md`).

### Migraciones

- `20261103193000_restore_cancel_reason`: amplía el CHECK de `cancel_reason` con `RESTORED` para que `post-restore` pueda cancelar así.
