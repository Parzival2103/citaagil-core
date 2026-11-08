# Compilación — 2026-11-08

`main` en `3753bd6` (PR #35). Staging corre `main-3753bd6`.

## Dónde vamos

Todo el código de la 1.0.0 está en `main`. Se publica cuando la consola del operador haga un alta de prueba de punta a punta sin tocar el VPS a mano (decisión del usuario, 2026-11-06). Estado y registro: `docs/status.md`, filas del 2026-11-07 y 2026-11-08.

## Hecho (no rehacer)

- V9 completo (PR #23 y #24): versiones, ventana de actualización, alertas, respaldos cifrados en el hosting, vigía y ensayo mensual.
- Alta de clientes y dominios (PR #26), consola del operador (PR #25, #27, #30) y `pnpm cli stats` (PR #29).
- Seguridad antes de la 1.0.0 (plan PR #28, código PR #31): cabeceras, topes de login por IP y por correo, límites de comprobantes, topes de contenedor y respaldos solo para root.
- Enlace del Propietario solo por POST (PR #32), apagado ordenado con `tini` (PR #33) e `install.sh` que espera a la base (PR #34).
- VPS asegurado con el usuario (Task 9 del plan de seguridad): CloudPanel con 2FA y sin el 8443 abierto, SSH solo con llaves (`01-endurecer.conf`), fail2ban de 1 h y staging solo para root.
- Scripts y consola instalados en el VPS (`subir-ops.sh`); la consola se abre con `ssh -N -L 3099:127.0.0.1:3099 lebytek-vps`.
- Staging con el compose de topes, el tope de cuerpo del vhost y `main-3753bd6`; comprobados topes, `tini`, cabeceras, 413 y los dos 429.

## Decisiones de esta etapa

- 1.0.0 tras el alta de prueba; 1.0.1 = los ~30 errores menores de QA (la lista la tiene el usuario; no está en el repo) más los Bajos B1–B9 de [la revisión de seguridad](../superpowers/plans/2026-11-06-revision-seguridad.md).
- [Plan de seguridad](../superpowers/plans/2026-11-06-seguridad-antes-1.0.0-implementation.md): A1–A3 en el VPS, A3/A4/M1–M5 en código, M6 en una ventana del VPS.
- D-28 (alta en un paso) y D-29 (consola) en [docs/decisions.md](../decisions.md).

## Qué no reabrir

- La consola corre los scripts de `scripts/ops/`; no reimplementa nada ni abre un puerto público.
- `upgrade-remote.sh` no copia el compose: un cambio de compose es manual (MAYOR).
- Prisma 7.10.0 exacto; no editar migraciones aplicadas.
- Cada paso en el VPS, con el OK del usuario en ese momento.

## Siguiente paso

1. Arreglar la carrera de `alta-remote.sh` y `dominio-remote.sh`: prueban el 413 justo después de `systemctl reload nginx`.
2. Alta de prueba desde la consola con `main-3753bd6` (o la versión que siga) en un subdominio de `citaagil.com`.
3. `release.sh 1.0.0`.

Pendientes que no bloquean: qué llevó a `web` a 706 MiB de 768 en staging (repetir comprobante, estado de cuenta y CSV con el medidor con hora), el aviso de mantenimiento en el teléfono en el próximo despliegue, y M6 (177 actualizaciones de apt).
