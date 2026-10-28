# Compilación — 2026-10-27

Último commit de producto antes de esta fusión: `78a54b5`. La fusión de V6.5 entra en el commit de este cierre; si Git ya avanzó, manda `git log`. Staging sigue en `78a54b5` hasta un deploy nuevo.

## Dónde vamos

V0 a V7, el rediseño de Inicio y V6.5 (políticas, catálogo, salón, equipo y perfil) quedan en `main` al cerrar esta fusión. No hay entrega numerada siguiente empezada.

## Hecho (no rehacer)

- Interfaz de Inicio, cabecera y navegación: ver el cierre en `docs/status.md` (2026-10-27). Staging: https://staging.citaagil.com en `78a54b5`.
- V6.5: políticas, catálogo, edición de salón con turnos (sin apartar), equipo (rol, salones, archivar) y perfil (nombre y teléfono). Sin migración. Plan `docs/superpowers/plans/2026-10-27-v6.5-pantallas-pendientes-implementation.md`. Alcance `docs/superpowers/specs/2026-10-27-v6.5-pantallas-pendientes-design.md`. Spec r9.
- Perfil no está en «Más». Está en el menú de la cuenta, encima de «Cerrar sesión», en teléfono y computadora.

## Qué no reabrir

- No editar migraciones aplicadas. Prisma 7.10.0 exacto.
- «Por turnos» se guarda y sigue sin poder apartarse (`SHIFTS_UNSUPPORTED`).
- El color de acento es el de la instalación. «Mi empresa» no es un nombre comercial: la cabecera dice «Mis salones» o el salón único.
- `citaagil_test` se vació en la sesión del rediseño. La base de desarrollo no.

## Siguiente paso

Nada de V6.5 pendiente de código. Lo que sigue es lo que el usuario pida; no hay Task 1 abierta. Si se quiere ver V6.5 en staging, hace falta otro `scripts/ops/deploy-staging.sh`.
