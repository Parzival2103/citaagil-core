# Compilación — 2026-11-02

`main` en `02ac1bf` (PR 16, V8). Staging corre `02ac1bf`.

## Dónde vamos

V8 (`docs/superpowers/plans/2026-10-29-v8-onboarding-implementation.md`) está cerrado, fusionado en `main` y desplegado en staging. El cierre con pruebas, hallazgos y deploy está en `docs/status.md` (filas «V8 Task 15», «V8 Task 16» y «V8: publicación y deploy a staging»).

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

Sin entrega siguiente empezada; la elige el usuario. Queda a mano probar una subida real de comprobante en staging. El worktree `.worktrees/v8-onboarding` ya se puede borrar.

Menores anotados, sin arreglar: barra del asistente por posición, capacidad 0 precargada, Catálogo sin transacción común y entrada de glosario. En esta máquina `pnpm` no está en el PATH de la sesión del agente: se usaron los binarios de `node_modules/.bin`.
