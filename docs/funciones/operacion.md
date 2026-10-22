# Operación

> Estado: Disponible en parte (V0: instalación, respaldo, restauración, salud del sistema) · Planeado (V9: demo, actualización con ventana de mantenimiento, supervisión y ensayo mensual) · Revisado: 2026-10-21 contra `42d108d` · Fuente: spec §2.1 (fila Operación), §8.3, §10, D-22, D-24, CA-10, CA-21, CA-24

## Qué resuelve

Cada empresa usa su propia copia de Cita Ágil, que alguien con acceso al servidor (el operador) instala, respalda, restaura y vigila. Esta página explica, sin entrar en los pasos técnicos, qué se puede esperar de esa operación: cómo se instala una empresa nueva, cómo se respalda y se recupera, cómo saber si el sistema está sano y qué falta todavía. Los pasos y los comandos exactos están en [Operación técnica](../tecnica/operacion.md) y [Trabajos y comandos](../tecnica/trabajos.md).

Una parte de esta función ya está disponible y otra aún no. Hoy el operador puede instalar, respaldar, restaurar a una instalación vacía y consultar la salud del sistema. La actualización con ventana de mantenimiento, la supervisión con alertas, la instalación de demostración y el ensayo mensual de restauración aún no están disponibles. Lo marcado como Planeado aún no está disponible, describe lo aprobado y puede cambiar.

## Quién puede hacerlo

Ninguna de estas acciones tiene pantalla: las hace el operador desde una terminal del servidor. Las personas con roles dentro de la aplicación no intervienen.

| Acción                                                  | Operador (acceso al servidor)                                           | Propietario | Administrador | Vendedor |
| ------------------------------------------------------- | ----------------------------------------------------------------------- | ----------- | ------------- | -------- |
| Instalar una empresa nueva                              | Sí                                                                      | No          | No            | No       |
| Crear al primer Propietario                             | Sí                                                                      | No          | No            | No       |
| Respaldar                                               | Sí                                                                      | No          | No            | No       |
| Restaurar un respaldo en una instalación vacía          | Sí                                                                      | No          | No            | No       |
| Consultar la salud del sistema                          | Sí; también cualquiera con la dirección, sin iniciar sesión (OPE-RN-12) | No          | No            | No       |
| Generar un enlace de recuperación de acceso por consola | Sí                                                                      | No          | No            | No       |
| Actualizar la versión con ventana de mantenimiento (V9) | Sí (Planeado)                                                           | No          | No            | No       |

Detalle por estado: matriz de permisos de QA (`docs/qa/permisos.md`, se publica con la entrega de QA) · spec §4.3. El operador actúa en el sistema con un actor propio que queda en la auditoría con su nombre (spec §4.4).

## Estados y cambios de estado

El sistema informa su salud en tres estados. Los cambia el propio sistema, según lo que mida.

| Desde            | Hacia            | Quién      | Qué lo dispara                                                                                |
| ---------------- | ---------------- | ---------- | --------------------------------------------------------------------------------------------- |
| Sano             | Degradado        | El sistema | El worker lleva más de 5 minutos sin dar señal de vida, o su última señal reportó un fallo    |
| Degradado        | Sano             | El sistema | El worker vuelve a dar señal de vida                                                          |
| Sano o Degradado | Caído            | El sistema | La base de datos no responde                                                                  |
| Caído            | Sano o Degradado | El sistema | La base responde de nuevo; queda Sano si el worker tiene una señal reciente y Degradado si no |

## Reglas

- **OPE-RN-01** Disponible (V0). Una instalación atiende a una sola empresa. Vive en su propia carpeta del servidor, con su propio `docker-compose.yml`, su propio archivo `.env` y su propia base de datos y volumen de archivos. Dos instalaciones no comparten datos, y ninguna instalación real trae datos de ejemplo. Fuente: spec §10, D-22. Ver [Operación técnica](../tecnica/operacion.md).
- **OPE-RN-02** Disponible (V0). Para instalar, el operador da la carpeta, la imagen con su versión, la dirección pública de la aplicación y, opcionalmente, el modo. El programa crea la carpeta, genera un `.env` nuevo con una contraseña de base de datos y un secreto de sesión aleatorios (solo lo puede leer quien lo creó), levanta la base, aplica las migraciones, levanta la aplicación y el worker, y espera hasta cerca de 60 segundos a que el sistema responda sano. Si lo logra, dice «instalación lista en <carpeta>». Si no, dice «health no respondió a tiempo», muestra las últimas 50 líneas del registro de la aplicación y termina con error. Si la carpeta ya tenía un `.env`, lo conserva. El `.env` nuevo trae `WHATSAPP_PROVIDER=fake`. Fuente: spec §10, CA-10. Ver H-13 para las diferencias entre la imagen del spec y la real.
- **OPE-RN-03** Disponible (V0). La instalación queda vacía: sin usuarios. El primer Propietario lo crea el operador con el comando `create-owner`; no hay registro desde la pantalla. Fuente: spec §10, CA-22. Ver ACC-RN-08. ⚠ difiere del spec: CA-10 dice que `install.sh` crea el propietario; el script no lo hace (ver H-38).
- **OPE-RN-04** Disponible (V0). El instalador se niega a seguir, y apaga la base que acaba de levantar, si la carpeta se llama `citaagil` o empieza con `citaagil-`: dice «BLOCKED: el proyecto Compose es citaagil; no se toca el Postgres de desarrollo». Así una instalación real nunca se confunde con la base de desarrollo. Fuente: `scripts/ops/install.sh`; sin fuente en el spec.
- **OPE-RN-05** Disponible (V0). La base de datos no publica ningún puerto hacia fuera. La aplicación solo publica en la dirección local del servidor (`127.0.0.1`), en el puerto de la instalación, para que el servidor web del host la exponga con su dominio. El worker no atiende peticiones web. La aplicación y el worker se reinician solos si se caen, salvo que alguien los detenga; la base no tiene reinicio automático. Fuente: spec §10.
- **OPE-RN-06** Disponible (V0). Al arrancar, la aplicación y el worker validan su configuración. Si falta una variable obligatoria o es inválida, el proceso no arranca y el error empieza con «Configuración inválida:» y dice cuál. Con el modo `rehearsal`, el programa fuerza el proveedor de WhatsApp simulado y descarta el correo, aunque el `.env` diga otra cosa. Fuente: spec §10. Ver [variables en Operación técnica](../tecnica/operacion.md#variables-de-entorno).
- **OPE-RN-07** Disponible (V0). El respaldo guarda primero la base de datos y después los archivos (PDF y logo). Ese orden garantiza que todo documento de la base tenga su archivo, porque los PDF son inmutables y solo se añaden. El operador da la carpeta de la instalación y la carpeta de destino; el respaldo escribe `db-<marca>.dump`, `files-<marca>.tgz` y un archivo `LATEST` con la marca de tiempo (UTC), y dice «respaldo <marca> en <destino>». No requiere ventana de mantenimiento, pero necesita la base y la aplicación encendidas. Fuente: spec §10, CA-10.
- **OPE-RN-08** Disponible (V0). El respaldo lo programa el operador en el servidor. La aplicación no lo agenda, no borra respaldos viejos, no los copia a otro lugar y no avisa si pasan días sin respaldar. El spec pide uno diario (pérdida máxima de 24 horas). Todo lo demás es Planeado (V9, OPE-RN-17 y OPE-RN-18). Fuente: spec §10.
- **OPE-RN-09** Disponible (V0). Restaurar es siempre sobre una instalación recién creada y sin uso: se instala primero y se restaura después. Reemplaza la base completa y borra los archivos actuales por los del respaldo. Detiene la aplicación y el worker, restaura, aplica las migraciones, los vuelve a levantar y corre la verificación. Sin marca, usa la última. Si todo sale bien dice «restauración <marca> verificada en <carpeta>». ⚠ difiere del spec: el programa no comprueba que la instalación esté vacía, así que un descuido restaura sobre una instalación con datos y los pierde (ver H-38). Fuente: spec §10, CA-10.
- **OPE-RN-10** Disponible (V0). Para ensayar una restauración, la instalación que recibe la copia se crea con el modo `rehearsal`. Así, aunque el respaldo traiga trabajos pendientes, no se manda ningún mensaje real ni correo. Hoy el programa no obliga a usar ese modo al restaurar (H-38) y no hay mensajes de WhatsApp todavía (V5). Fuente: spec §10, D-22, CA-10.
- **OPE-RN-11** Disponible (V0). Al terminar de restaurar se corre una verificación que imprime un resultado con «ok», la última migración, el conteo de filas clave y la lista de problemas. Detecta migraciones sin terminar («Hay migraciones sin terminar»), la falta de la fila única de empresa o de configuración («Faltan filas de empresa/configuración») y que no haya usuarios («No hay usuarios»). Si hay problemas termina con error y la restauración no se da por verificada. ⚠ difiere del spec: no compara la migración esperada, ni los PDF contra su huella, ni prueba el acceso del Propietario ni la lectura de un evento (ver H-11). Fuente: spec §10, CA-10.
- **OPE-RN-12** Disponible (V0). La dirección `/api/health` responde sin iniciar sesión. Dice si la base responde, la última migración aplicada, la versión instalada y cuántos segundos hace que el worker dio señal de vida. Está «ok» (código 200) si la base responde y la señal tiene 300 segundos o menos y no reportó fallo; «degraded» (código 503) si falta, es más vieja o reportó fallo; «down» (código 503) si la base no responde. También informa la antigüedad del último vencimiento de apartados, pero eso no cambia el estado. Fuente: spec §10, §8.3.
- **OPE-RN-13** Disponible (V0). El worker da señal de vida cada minuto. El contenedor del worker se marca como no sano con el mismo criterio que la salud del sistema. Si el worker estuvo caído, cada tarea con horario que se perdió corre una sola vez al volver, no una por cada ejecución perdida. Fuente: spec §8.3, §10.
- **OPE-RN-14** Disponible (V0). Cada día a las 09:15 UTC el worker hace una limpieza: borra los registros de repetición de envíos de más de 30 días, las señales de vida de colas que nadie actualiza en 30 días y los archivos temporales de PDF de más de un día. No toca pagos, eventos, documentos ni auditoría. Fuente: spec §5.2 (I-10), §8.3.
- **OPE-RN-15** Disponible (V0). El respaldo de la base incluye también los trabajos pendientes del worker, las cuentas de acceso y los consecutivos de folios, porque todo vive en la misma base. Un trabajo se registra en la misma operación que el hecho que lo origina: si la operación falla, ni el hecho ni el trabajo quedan. Fuente: spec §10, §8.3, CA-21.
- **OPE-RN-16** Disponible (V0). Los registros de la aplicación salen en formato JSON por la salida estándar de cada contenedor, con ciertos campos de credenciales (contraseñas, tokens, secretos y cabeceras de sesión) ocultos como «[redactado]»; el operador los lee con los registros de Docker Compose. Las instalaciones creadas con `install.sh` no usan contraseñas por defecto, y no hay cuentas de servicio con acceso web. Si alguien pierde el acceso, el operador genera un enlace de un solo uso con `reset-access`. Fuente: spec §10, CA-22. Ver ACC-RN-12.
- **OPE-RN-17** Planeado (V9). Actualizar la versión tendrá una ventana de mantenimiento (`upgrade.sh <cliente> <versión>`): modo mantenimiento (las acciones que cambian datos responden 503 con un aviso), apagado ordenado del worker (hasta 60 segundos), respaldo consistente, nueva imagen, migraciones, arranque y una prueba de humo con salud, un inicio de sesión de prueba y la lectura de un evento; y solo entonces reabre. Si algo falla antes de reabrir, restaura el respaldo y la imagen anterior. Si falla después de reabrir, no restaura solo: hay un procedimiento de conciliación manual. Hoy no existe: una actualización se hace a mano, sin ventana ni modo mantenimiento. Puede cambiar. Fuente: spec §10, CA-24, CA-10.
- **OPE-RN-18** Planeado (V9). La supervisión será un script del servidor que corre cada 5 minutos, consulta la salud y la antigüedad del último respaldo (menos de 26 horas) y avisa a un webhook (ntfy, Slack o Telegram) con reintento. Las alertas previstas son: salud caída, vencimiento de apartados sin señal por más de 5 minutos, cola de mensajes fallidos con elementos, mensajes inciertos por más de 24 horas, documentos fallidos o faltantes y respaldo atrasado. Además, los respaldos tendrán retención de 14 diarios y 8 semanales y una copia a un destino externo (O-05). Hoy `ALERT_WEBHOOK_URL` solo se valida: nada avisa si la salud falla. Puede cambiar. Fuente: spec §10, O-05.
- **OPE-RN-19** Planeado (V9). La instalación de demostración será una más, con la misma imagen y el mismo código que producción, en el modo `rehearsal` (perfil `demo`). Un comando cargará clientes, eventos, pagos y citas ficticios, y otro la reiniciará. Los datos de ejemplo nunca se mezclan con una empresa real. Hoy no existen el perfil ni los comandos; sí existe el modo `rehearsal`. Puede cambiar. Fuente: spec §10, D-22, D-24.
- **OPE-RN-20** Planeado (V9). Se ensayará una restauración cada mes y antes de cada versión, y se registrará cuánto tardó y qué resultado dio la verificación, frente a los objetivos de pérdida máxima de 24 horas y recuperación en 2 horas. Hoy la prueba de humo de operación (instala, crea un propietario, respalda, restaura en otra instalación y verifica) corre en cada integración a `main` o cuando el cambio lleva la etiqueta `ops`, sin registrar la duración. Puede cambiar. Fuente: spec §10, CA-10.
- **OPE-RN-21** Planeado (sin entrega asignada; depende de V5). Tras restaurar en una instalación de producción, un comando cancelará los mensajes pendientes cuya hora ya pasó, purgará los trabajos de aviso anteriores al respaldo y listará los mensajes enviados del intervalo perdido para que el operador decida si se reenvían. Hoy no existe (H-11); como todavía no se envían mensajes, no hay nada que cancelar. Puede cambiar. Fuente: spec §10.

## Límites actuales

- **Sin ventana de mantenimiento ni `upgrade.sh`**: la actualización es manual (V9).
- **Sin supervisión ni alertas**: nadie avisa si la salud falla o si el respaldo se atrasa; solo existe la dirección de salud (V9).
- **Respaldo manual**: no se agenda, no tiene retención ni copia externa (V9).
- **Sin protección al restaurar**: el script no comprueba que la instalación esté vacía ni obliga al modo `rehearsal` (H-38).
- **Verificación incompleta** de la restauración y sin `post-restore` (H-11).
- **Imagen distinta de la del spec**: no hay imagen publicada en un registro ni compilación para producción (H-13).
- **Sin instalación de demostración** ni comandos `seed-demo` y `reset-demo` (V9).
- **No hay pantalla**: nada de esto se ve en la aplicación; la única señal pública es `/api/health`.

## Dónde se ve

- En la terminal del servidor: `scripts/ops/install.sh`, `backup.sh` y `restore.sh`, y el CLI (`create-owner`, `reset-access`, `verify-restore`). Pasos y argumentos: [Operación técnica](../tecnica/operacion.md#scripts-de-scriptsops) y [Trabajos y comandos](../tecnica/trabajos.md#comandos-del-cli).
- En el navegador o con `curl`: `/api/health`.
- En Docker Compose: el estado de sano o no sano de cada contenedor y sus registros.
- Planeado (V9): `upgrade.sh`, `healthcheck.sh`, el perfil `demo`.

## Referencias

- Spec del producto §2.1, §5.2, §8.3, §10; decisiones D-22, D-24 (en [docs/decisions.md](../decisions.md)); criterios CA-10, CA-21, CA-22, CA-24.
- Plan maestro: [V0 (operación básica) y V9 (operación completa)](../superpowers/plans/2026-10-12-cita-agil-master-plan.md). V9 todavía no tiene alcance propio.
- Páginas relacionadas: [Operación técnica](../tecnica/operacion.md), [Trabajos y comandos](../tecnica/trabajos.md), [Acceso y equipo](acceso-y-equipo.md), [Configuración](configuracion.md).
- Hallazgos que afectan esta página: H-11 (verificación y `post-restore`), H-13 (imagen), H-38 (instalación y restauración), todos en [los hallazgos](../superpowers/plans/2026-10-21-documentacion-hallazgos.md).
- Pruebas por regla:
  - OPE-RN-02, OPE-RN-07, OPE-RN-09, OPE-RN-10 y OPE-RN-11: la prueba de humo `scripts/ops/ci-smoke.sh`, que corre en CI en el trabajo `ops-smoke` (instala, respalda, restaura y verifica); `tests/db/cli.test.ts` (la verificación).
  - OPE-RN-06: `tests/unit/config.test.ts` (modo `rehearsal`).
  - OPE-RN-12: `tests/db/health.test.ts`.
  - OPE-RN-13: `tests/db/worker-healthcheck.test.ts`, `tests/db/worker-schedules.test.ts`.
  - OPE-RN-14: `tests/db/maintenance-cleanup.test.ts`.
  - OPE-RN-15: `tests/db/pgboss-tx.test.ts`, `tests/db/receipt-issue.test.ts` (CA-21).
  - OPE-RN-01, OPE-RN-03, OPE-RN-04, OPE-RN-05, OPE-RN-08 y OPE-RN-16: sin prueba automática propia; QA las cubrirá.
  - OPE-RN-17 a OPE-RN-21 (Planeado): sin prueba; no existen aún.
