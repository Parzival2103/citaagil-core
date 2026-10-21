# Trabajos y comandos

Lo que corre fuera de una petición web: el `worker` (colas y tareas programadas de pg-boss) y el CLI de operación. Los dos usan la misma imagen que `web`, se conectan a la misma base y llaman a los casos de uso con un actor de sistema (`systemCtx` en `src/lib/authz.ts`), nunca con una persona. Contrato: [spec §8.3](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#83-trabajos-pg-boss-12371) y [§10](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#10-despliegue-configuración-migraciones-respaldos-y-recuperación).

Revisado: 2026-10-21 contra `45a6282`.

## Cómo funciona el worker

- Se arranca con `pnpm worker` (`src/jobs/worker.ts`). Crea la instancia de pg-boss (`src/jobs/boss.ts`, esquema `pgboss` de la misma base), asegura las colas con sus políticas (`ensureQueues`), programa las tareas con cron y registra los handlers.
- Los nombres de cola están en `src/jobs/queues.ts` (`QUEUES`). Un handler vive en `src/jobs/handlers/` y solo orquesta: la lógica está en un caso de uso.
- **Encolado atómico.** Un caso de uso que encola dentro de una transacción usa `enqueueInTx(tx, …)`, que pasa `fromPrisma(tx)` a pg-boss: si la transacción se revierte, el trabajo también.
- **Ejecución no atómica.** Completar un trabajo y guardar su resultado son pasos distintos, así que los handlers son idempotentes (reclamo condicional, `WHERE status = …`, claves deterministas). No se usan workers transaccionales porque el render de PDF no debe correr dentro de una transacción.
- **Latido.** La tarea `worker.heartbeat` escribe cada minuto en `worker_heartbeats`. `/api/health` y el healthcheck del contenedor `worker` leen ese latido (ver [operación](operacion.md#salud-del-sistema)).
- **Apagado.** `SIGTERM` o `SIGINT` detienen el worker de forma ordenada (`boss.stop` con espera de hasta 30 segundos).
- Al arrancar, el worker también prepara el logo de los documentos (`appearanceService.ensureLogoAsset`, acción `system.renderDocument`).

## Colas que existen

| Cola                  | Qué hace                                                                                                                                                                                              | Cuándo corre                                                                                                                                                                                  | Handler y acción `system.*`                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `worker.heartbeat`    | Registra que el worker está vivo (`worker_heartbeats`).                                                                                                                                               | Cron cada minuto.                                                                                                                                                                             | `handlers/heartbeat.ts` (`recordHeartbeat`). No llama a `authorize`.                                                   |
| `holds.expire`        | Expira los apartados vencidos que no tienen dinero cobrado; cada uno en su transacción y bajo el candado del evento. Registra el latido `holds.expire` con el conteo.                                 | Cron cada minuto. Sin reintentos (`retryLimit` 0), vence a los 120 s.                                                                                                                         | `handlers/holds-expire.ts` → `expireHoldIfDue` (`src/usecases/expire-hold.ts`), acción `system.expireHold`.            |
| `events.complete`     | Pasa a realizado los eventos confirmados cuya ocupación (incluido el montaje posterior) ya terminó; cada uno en su transacción.                                                                       | Cron cada hora, en el minuto 0. Sin reintentos, vence a los 900 s.                                                                                                                            | `handlers/events-complete.ts` → `completeEvent` (`src/usecases/complete-event.ts`), acción `system.completeEvent`.     |
| `maintenance.cleanup` | Borra registros de idempotencia de más de 30 días, latidos que nadie actualiza en 30 días y temporales de render (`.tmp`) de más de un día en `documents/` y `documents/assets/`. Registra su latido. | Cron diario a las 09:15 UTC. Sin reintentos, vence a los 600 s.                                                                                                                               | `handlers/maintenance-cleanup.ts`, acción `system.cleanup` (la autoriza con `authorize`).                              |
| `documents.render`    | Genera el PDF de un documento emitido (fase 2) a partir de su foto de datos y lo escribe de forma atómica en `FILES_DIR`.                                                                             | Lo encola `issue-document` en la misma transacción de emisión (una por documento: `singletonKey` es el id). Hasta 4 intentos con espera creciente (primera espera de 5 s), vence a los 180 s. | `handlers/documents-render.ts` → `renderDocument` (`src/usecases/render-document.ts`), acción `system.renderDocument`. |
| `ping`                | Cola de pruebas: el handler solo escribe una línea de registro.                                                                                                                                       | Solo si algo encola en ella (nada en el código de producto). Hasta 3 intentos.                                                                                                                | Función anónima en `src/jobs/worker.ts`. No llama a `authorize`.                                                       |

Notas:

- **Programación con `missed: 'once'`.** Si el worker estuvo caído, una tarea con cron que se perdió corre una vez al volver, no una por cada ejecución perdida.
- **`documents.render` y el reintento manual.** Los intentos 1 a 3 que fallan suben el error a pg-boss, que reintenta. Al cuarto fallo el documento queda `FAILED` con el último error y la pantalla ofrece «Reintentar» (`retryRender` en `src/usecases/document-access.ts`). Si el PDF falta o su hash no coincide al descargar, el documento pasa a `MISSING` y se regenera desde la misma foto de datos.
- **Acciones sin uso.** `system.sendMessage`, `system.pollMessage` y `system.postRestore` existen en la matriz de `src/lib/authz.ts`, pero ningún código las usa todavía (son de V5 y de la restauración).

## Colas planeadas

Del [spec §8.3](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#83-trabajos-pg-boss-12371). No existen en `src/jobs/queues.ts`.

| Cola                  | Etiqueta             | Qué hará                                                                                                       |
| --------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------- |
| `reminders.send`      | En construcción (V5) | Enviar cada mensaje de aviso de cita en su hora, con reintentos y cola de mensajes fallidos (`reminders.dlq`). |
| `reminders.status`    | En construcción (V5) | Consultar al proveedor el estado de un mensaje aceptado.                                                       |
| `reminders.reconcile` | En construcción (V5) | Revisión diaria de mensajes aceptados sin confirmar o inciertos, para la pantalla de conciliación.             |

## Comandos del CLI

Se ejecutan con `pnpm cli <comando>` (`src/cli/index.ts`). En una instalación en contenedor: `docker compose --profile prod run --rm --no-deps web pnpm cli <comando>` desde el directorio de la instalación. El operador se identifica con `--operator <nombre>` o con la variable de entorno `OPERATOR`; si falta, se registra como «desconocido». Cada comando usa `systemCtx('cli:<comando>', operador)` y deja la auditoría con ese nombre.

| Comando          | Uso                                                                                                                         | Qué hace                                                                                                                                                                                                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create-owner`   | `pnpm cli create-owner --email <correo> --name <nombre> --password <contraseña> [--operator <nombre>] [--allow-additional]` | Crea el primer propietario (y las filas únicas de empresa y configuración si faltan). Si ya hay un propietario activo falla con `OWNER_EXISTS`, salvo con `--allow-additional`. Audita `owner.create`. No hay otra forma de crear cuentas: el registro público está deshabilitado. |
| `reset-access`   | `pnpm cli reset-access --email <correo> [--operator <nombre>]`                                                              | Genera un enlace de un solo uso de 30 minutos para restablecer la contraseña de un usuario activo, lo imprime y audita `access.reset-link`. Al usarlo se cierran las sesiones del usuario.                                                                                         |
| `verify-restore` | `pnpm cli verify-restore`                                                                                                   | Comprueba una base restaurada: última migración terminada, que no haya migraciones sin terminar, conteos de tablas clave, que existan las filas de empresa y configuración y que haya al menos un usuario. Imprime JSON y sale con código 2 si hay problemas.                      |
| `render-pending` | `pnpm cli render-pending [--operator <nombre>]`                                                                             | Genera los PDF de los documentos pendientes o faltantes (por ejemplo, tras un worker caído). Imprime cuántos quedaron listos y cuántos fallaron; sale con código 2 si alguno falló.                                                                                                |

Notas:

- Los comandos usan un actor de sistema, pero ninguno llama a `authorize` con `system.createOwner`, `system.resetAccess` o `system.verifyRestore`, aunque esas acciones están en la matriz ([H-11 en los hallazgos](../superpowers/plans/2026-10-21-documentacion-hallazgos.md)).
- La contraseña en `--password` queda en el historial del shell: es una limitación del comando actual.
- El spec también describe `post-restore`, `change-timezone`, `seed-demo` y `reset-demo`. Ninguno existe todavía (ver abajo).

## Comandos planeados

| Comando           | Etiqueta                       | Qué hará                                                                                                                                     |
| ----------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `post-restore`    | Planeado (con la restauración) | Tras restaurar en producción, cancelar mensajes pendientes vencidos y purgar trabajos anteriores al respaldo. Depende de los mensajes de V5. |
| `seed-demo`       | Planeado (V9)                  | Cargar clientes, eventos, pagos y citas ficticios en la instalación demo.                                                                    |
| `reset-demo`      | Planeado (V9)                  | Reiniciar la instalación demo.                                                                                                               |
| `change-timezone` | Planeado (v1.1)                | Cambiar la zona horaria de una instalación con recálculo asistido de ocupaciones futuras.                                                    |
