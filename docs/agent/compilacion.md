# Compilación — 2026-11-02

Rama `v8-onboarding` (worktree `.worktrees/v8-onboarding`), sin fusionar. Base: `main` en `33a7aaf` (PR 15).

## Dónde vamos

El plan V8 (`docs/superpowers/plans/2026-10-29-v8-onboarding-implementation.md`) está cerrado: las 16 tareas están implementadas, revisadas y verificadas en la rama. El cierre con pruebas y hallazgos está en `docs/status.md` (filas «V8 Task 15» y «V8 Task 16»). Nada está en `main` todavía.

## Hecho (no rehacer)

- Asistente `/empezar/*` a pantalla completa: Starter 4 pasos y Plus/Max 6. Desvío del Propietario desde `(app)/layout`. Franja «Primeros pasos» en Inicio.
- Marcas `Company.onboardingConfirmedAt` y `Settings.policiesConfirmedAt` (`TIMESTAMP(3)`), con relleno donde ya había un salón activo.
- Cambios del usuario: color de fábrica `#366EDD`; políticas de fábrica 20 %, 14 días y 5 %; Salón con dos campos y 120 min de montaje y limpieza.
- Revisión del coordinador y arreglos en `65bb934`: mensajes de Catálogo, `error.tsx` del asistente y «Abonar» sin vencidos.
- Documentación en `605b9d8`: CFG-RN-23 a 33, REP-RN-11 y QA-ONB-01 a 08.
- Spec r11: parche de §2.1 y §7.2 (onboarding por plan) aprobado por el usuario el 2026-11-02. `docs/producto/modulos.md` ya anuncia el asistente (aprobado el mismo día).

## Qué no reabrir

- Mínimo obligatorio: Empresa, Salón y Políticas. Nada se descarta. Los hitos son datos reales, sin tour ni datos de ejemplo.
- No editar migraciones aplicadas. Prisma 7.10.0 exacto.

## Siguiente paso

Lo decide el usuario:

1. Aprobar la rama para fusionarla y publicarla.

Menores anotados, sin arreglar: barra del asistente por posición, capacidad 0 precargada, Catálogo sin transacción común y entrada de glosario. En esta máquina `pnpm` no está en el PATH de la sesión del agente: se usaron los binarios de `node_modules/.bin`.
