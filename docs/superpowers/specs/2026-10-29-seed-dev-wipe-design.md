# Semilla y vaciado de desarrollo — alcance y diseño

> **For agentic workers:** este documento fija cómo sembrar y vaciar datos de prueba en desarrollo (y, con flag explícito, en staging). Aprobado en conversación el 2026-10-29. El plan ejecutable se escribe después, con `writing-plans`. Sin código de producto hasta ese plan. No forma parte de V8 onboarding.

**Goal:** Quien desarrolla o prueba pantallas puede, en un comando, vaciar la instalación hasta un estado casi nuevo o llenarla con datos sintéticos creíbles (historial de meses relativos a hoy, abonos periódicos, gastos, métricas) y elegir la densidad con perfiles nombrados. Cuando termina la prueba, vacía otra vez y vuelve a vistas vacías.

**Architecture:** Un solo paquete de scripts bajo `scripts/dev/` con dos entradas (`seed:local`, `wipe:local`). Guardias de entorno antes de tocar la base. Perfiles (`empty`, `smoke`, `metrics`, `full`) más flags. El vaciado deja empresa + Propietario. Los perfiles con datos hacen wipe → base → historial (Prisma/tx con fechas explícitas) → capa viva (casos de uso). Nombres y densidades se inspiran en un dump legacy de salones; no se importa el dump.

**Tech Stack:** El de V0–V7. Prisma, casos de uso existentes, `sharp` para comprobantes mínimos. Sin dependencias nuevas. Sin tocar `../villanovenasur` ni `../crmsalones` en runtime.

**Spec de producto:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`. Este diseño no cambia reglas de negocio ni el onboarding (V8). Solo herramientas de entorno.

## Decisiones (acordadas el 2026-10-29)

1. **Local libre; staging solo con flag.** `APP_MODE=dev` y base `citaagil_dev` corren sin fricción extra (sí exigen `SEED_PASSWORD`). Staging (`APP_MODE=rehearsal` u otra detección acordada en el plan) exige `--i-know-this-is-staging` y aborta sin él. Cualquier otro entorno o base desconocida aborta siempre.
2. **Perfiles + flags, no menú interactivo.** Perfiles de entrada: `empty`, `smoke`, `metrics`, `full`. Flags: `--months N`, `--seed <entero>`, `--no-wipe` (excepcional), el flag de staging.
3. **Sintético, no importador.** El SQL legacy (`villanov_db`) es referencia de nombres, conceptos de gasto y densidad mensual. Se versiona un diccionario de pilas/apellidos mezclables en el repo. No hay perfil `from-legacy` ni lectura del dump en runtime.
4. **Fechas relativas a la corrida.** El historial cubre por defecto ~7 meses atrás y ~45 días adelante. Nunca fechas fijas de calendario que caduquen. `--months` ajusta solo el pasado. La densidad respeta una curva de temporada (alta / media / baja), inspirada en Villa, no clonada mes a mes.
5. **Vaciado duro.** Borra negocio, catálogo, políticas editables y usuarios que no sean el Propietario conservado. Deja empresa, apariencia mínima y ese Propietario. `wipe:local` es el mismo código que `--profile empty`.
6. **Dos capas de escritura.** Historial pasado: Prisma/tx con timestamps explícitos (los casos de uso rechazan registro manual en día pasado). Capa viva (hoy ± pocos días): casos de uso reales (`quickCapture`, `registerPayment`, `stagePaymentProof`, etc.).
7. **Un solo camino.** El `scripts/dev/seed-local.ts` actual (Comisiones) se absorbe en estos perfiles/flags. No quedan dos semillas que peleen.

## Comandos

```
pnpm wipe:local [--i-know-this-is-staging]
pnpm seed:local -- --profile <empty|smoke|metrics|full> [flags]
```

Flags:

| Flag | Efecto |
|---|---|
| `--profile` | Obligatorio en `seed:local`. Sin él, aborta (evita sembrar `metrics` por accidente). `wipe:local` implica `empty`. |
| `--months N` | Meses de historial hacia atrás. Default 7 en `metrics`/`full`. Ignorado en `empty`/`smoke`. |
| `--seed N` | Semilla RNG para nombres, densidades y montos reproducibles. |
| `--no-wipe` | Omite el vaciado previo. Solo para recuperación manual; documentado como excepcional. |
| `--i-know-this-is-staging` | Permite correr en staging. |

`SEED_PASSWORD` (≥ 10 caracteres) recrea las contraseñas de los usuarios del seed. `SEED_OWNER_EMAIL` elige el Propietario a conservar si hay más de uno.

## Perfiles

| Perfil | Wipe | Base | Historial | Vivo |
|---|---|---|---|---|
| `empty` | Sí | — | — | — |
| `smoke` | Sí | Sí | — | 2–3 eventos/citas en hoy ± pocos días |
| `metrics` | Sí | Sí | 6–8 meses densos | Cola por revisar, apartados activos, pendiente visible |
| `full` | Sí | Sí | Igual que `metrics` | Lo de `metrics` + citas/WhatsApp de muestra + comprobantes mínimos + cotizado/apartado |

### Base

- Dos salones con nombres creíbles (p. ej. Jardín / Terraza), capacidades y modos de ocupación distintos.
- Catálogo corto (paquetes y servicios con precios en centavos).
- Equipo: Propietario conservado + 1 Administrador + 2 Vendedores con comisiones distintas; correos `@citaagil.local`.
- Políticas razonables (anticipo, horas de apartado, etc.) acordes al plan Max local.

### Historial (`metrics` / `full`)

- Densidad orientativa: temporada alta ~22–28 eventos/mes, media ~14–18, baja ~8–12.
- Mix orientativo: ~70 % completados liquidados, ~10 % cancelados, ~15 % con saldo o abonos a medias ya en el pasado, ~5 % cotizados abandonados.
- Abonos: 2–4 por evento liquidado (anticipo → parciales → liquidación), fechas entre la creación sintética y el día del evento; estado aceptado.
- Gastos: 0–2 ligados al evento completado + 3–6 de operación por mes (vocabulario tipo limpieza, químicos, internet, decoración).
- Montos: rangos realistas (orden de 4 000–25 000 MXN por evento según salón/paquete); abonos en cifras redondas.
- Comisiones: entradas y, donde el mes lo permita en el modelo actual, pagos de comisión coherentes con los vendedores del seed.
- Escritura bajo scripts de desarrollo únicamente; no se expone API ni Server Action de “backdate”.

### Capa viva

- Pasa por casos de uso para ejercitar invariantes actuales.
- Incluye al menos un abono “Por revisar” y ocupación futura visible en Calendario/Inicio cuando el perfil lo pide.
- Comprobantes: PNG mínimo con `sharp`, como el seed actual.

## Nombres y privacidad

- Diccionario versionado en el repo (pilas y apellidos separados, mezclables). Fuente de inspiración: etiquetas de evento y conceptos del dump legacy; no se copia el dump ni teléfonos/correos reales.
- Teléfonos MX sintéticos únicos (10 dígitos válidos para las reglas actuales).
- Sin PII real. El dump del operador no se commitea.

## Guardias y seguridad

1. Resolver entorno: `dev` + `citaagil_dev` → OK; `rehearsal`/staging → exige flag; resto → abortar con mensaje claro.
2. Exigir `SEED_PASSWORD` cuando el perfil crea o resetea usuarios.
3. Conservar un solo Propietario (`SEED_OWNER_EMAIL` o la heurística actual: el que no es `@citaagil.local`).
4. No correr contra producción ni contra bases cuyo nombre no esté en la lista blanca del script.

## Validación

1. Asserts al final de la corrida: conteos mínimos por perfil (eventos, pagos aceptados, gastos, usuarios del equipo).
2. Prueba sin BD del generador de calendario (fechas relativas, densidad, reproducibilidad con `--seed`).
3. Documentar en `docs/tecnica/` (u operación) perfiles, flags y el aviso de staging.
4. Retirar o redirigir el seed monolítico de Comisiones al nuevo camino.

## Fuera de alcance

- Importar o sincronizar el SQL de Villa Novena / CRM anterior.
- Semilla automática en el deploy de staging.
- Cambiar reglas de negocio, CA o el onboarding V8.
- Menú interactivo TUI.
- Generar historial solo con casos de uso (rechazado: día pasado).

## Criterios de aceptación del diseño

1. `wipe:local` en `citaagil_dev` deja empresa + un Propietario y pantallas de negocio vacías.
2. `seed:local --profile metrics` produce, relativo a la fecha de corrida, varios meses con eventos, abonos aceptados y gastos; Reportes/Inicio/Cobros muestran cifras sin tocar producción.
3. Volver a ejecutar el mismo perfil con `--seed` fijo reproduce la misma forma (conteos y patrones), no necesariamente los mismos UUID.
4. Sin `--i-know-this-is-staging`, un intento contra staging aborta sin mutar.
5. `full` incluye capa viva con al menos un flujo por casos de uso (p. ej. por revisar o apartado futuro).
6. No existe un segundo script de semilla de Comisiones en conflicto.

## Relación con otras entregas

| Entrega | Relación |
|---|---|
| V8 onboarding | Independiente. La semilla no implementa ni sustituye el recorrido de 6 pasos. |
| Planes por instalación | El seed local asume Max (como el `.env` de desarrollo). No inventa un plan distinto. |
| Seed actual `seed-local.ts` | Se sustituye/absorbe; comportamiento de Comisiones legible queda cubierto por perfil o flag en el plan. |
