# Operación

> Estado: Disponible (V0 y V9) · Revisado: 2026-11-03 contra `bb93648` · Fuente: spec §2.1 (fila Operación), §8.3, §10, D-22, D-24, CA-10, CA-21, CA-24; [diseño V9](../superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md) §1–§4

## Qué resuelve

Cada empresa usa su propia copia de Cita Ágil, que alguien con acceso al servidor (el operador) instala, respalda, restaura, actualiza y vigila. Esta página explica, sin entrar en los pasos técnicos, qué se puede esperar de esa operación: cómo se instala una empresa nueva, qué ve la gente cuando hay una actualización, cómo se respalda y se recupera, cómo saber si el sistema está sano y cómo llegan los avisos. Los pasos y los comandos exactos están en [Operación técnica](../tecnica/operacion.md) y [Trabajos y comandos](../tecnica/trabajos.md).

Hoy el operador puede instalar, crear al primer Propietario, respaldar, restaurar, actualizar con ventana de mantenimiento, recibir avisos por WhatsApp si algo falla y ensayar la restauración cada mes. Las copias salen del servidor cifradas cada noche. La instalación de demostración, `seed-demo` y `reset-demo` quedaron fuera de esta entrega: no existen.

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
| Actualizar la versión con ventana de mantenimiento (V9) | Sí                                                                      | No          | No            | No       |
| Recibir los avisos de falla por WhatsApp                | Sí                                                                      | No          | No            | No       |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3. El operador actúa en el sistema con un actor propio que queda en la auditoría con su nombre (spec §4.4).

## Estados y cambios de estado

El sistema informa su salud en tres estados. Los cambia el propio sistema, según lo que mida.

| Desde            | Hacia            | Quién      | Qué lo dispara                                                                                |
| ---------------- | ---------------- | ---------- | --------------------------------------------------------------------------------------------- |
| Sano             | Degradado        | El sistema | El worker lleva más de 5 minutos sin dar señal de vida, o su última señal reportó un fallo    |
| Degradado        | Sano             | El sistema | El worker vuelve a dar señal de vida                                                          |
| Sano o Degradado | Caído            | El sistema | La base de datos no responde                                                                  |
| Caído            | Sano o Degradado | El sistema | La base responde de nuevo; queda Sano si el worker tiene una señal reciente y Degradado si no |

Aparte de la salud, una instalación puede estar **en mantenimiento**: mientras dura una actualización, la aplicación avisa y no deja guardar.

## Reglas

- **OPE-RN-01** Disponible (V0). Una instalación atiende a una sola empresa. Vive en su propia carpeta del servidor, con su propio `docker-compose.yml`, su propio archivo `.env` y su propia base de datos y volumen de archivos. Dos instalaciones no comparten datos, y ninguna instalación real trae datos de ejemplo. Fuente: spec §10, D-22. Ver [Operación técnica](../tecnica/operacion.md).
- **OPE-RN-02** Disponible (V0). Para instalar, el operador da la carpeta, la imagen con su versión, la dirección pública de la aplicación y, opcionalmente, el modo. El programa crea la carpeta, genera un `.env` nuevo con una contraseña de base de datos y un secreto de sesión aleatorios (solo lo puede leer quien lo creó), levanta la base, aplica las migraciones, levanta la aplicación y el worker, y espera hasta cerca de 60 segundos a que el sistema responda sano. Si lo logra, dice «instalación lista en <carpeta>». Si no, dice «health no respondió a tiempo», muestra las últimas 50 líneas del registro de la aplicación y termina con error. Si la carpeta ya tenía un `.env`, lo conserva. El `.env` nuevo trae `WHATSAPP_PROVIDER=fake`. Fuente: spec §10, CA-10. Ver H-13 para las diferencias entre la imagen del spec y la real.
- **OPE-RN-03** Disponible (V0). La instalación queda vacía: sin usuarios. El primer Propietario lo crea el operador con el comando `create-owner`; no hay registro desde la pantalla. Fuente: spec §10, CA-22. Ver ACC-RN-08. ⚠ difiere del spec: CA-10 dice que `install.sh` crea el propietario; el script no lo hace (ver H-38).
- **OPE-RN-04** Disponible (V0). El instalador se niega a seguir, y apaga la base que acaba de levantar, si la carpeta se llama `citaagil` o empieza con `citaagil-`: dice «BLOCKED: el proyecto Compose es citaagil; no se toca el Postgres de desarrollo». Así una instalación real nunca se confunde con la base de desarrollo. Fuente: `scripts/ops/install.sh`; sin fuente en el spec.
- **OPE-RN-05** Disponible (V0). La base de datos no publica ningún puerto hacia fuera. La aplicación solo publica en la dirección local del servidor (`127.0.0.1`), en el puerto de la instalación, para que el servidor web del host la exponga con su dominio. El worker no atiende peticiones web. La aplicación y el worker se reinician solos si se caen, salvo que alguien los detenga; la base no tiene reinicio automático. Fuente: spec §10.
- **OPE-RN-06** Disponible (V0). Al arrancar, la aplicación y el worker validan su configuración. Si falta una variable obligatoria o es inválida, el proceso no arranca y el error empieza con «Configuración inválida:» y dice cuál. Con el modo `rehearsal`, el programa fuerza el proveedor de WhatsApp simulado y descarta el correo, aunque el `.env` diga otra cosa. Fuente: spec §10. Ver [variables en Operación técnica](../tecnica/operacion.md#variables-de-entorno).
- **OPE-RN-07** Disponible (V0 y V9). El respaldo guarda primero la base de datos y después los archivos (PDF, logo y comprobantes de abonos). Ese orden garantiza que todo documento de la base tenga su archivo, porque los PDF son inmutables y solo se añaden. El operador da la carpeta de la instalación; el programa escribe `db-<marca>.dump`, `files-<marca>.tgz` y un marcador `ULTIMO_LOCAL`, y conserva los 3 respaldos locales más nuevos. Se puede lanzar a mano o dejar que el cron lo haga cada noche. No requiere ventana de mantenimiento. Fuente: spec §10, CA-10.
- **OPE-RN-08** Disponible (V9). El respaldo lo programa el operador en el servidor; la aplicación no lo agenda. Cada noche, un cron hace el respaldo de cada instalación y lo sube cifrado a un hosting aparte: se guardan 14 diarios y 8 semanales, más un espejo de archivos que solo crece. Los respaldos del hosting no se pueden abrir sin la contraseña de cifrado, que se guarda en el gestor de contraseñas del operador. Si el respaldo o la subida fallan, avisa por WhatsApp. Fuente: spec §10, CA-10; diseño V9 §4.
- **OPE-RN-09** Disponible (V0). Restaurar es siempre sobre una instalación recién creada y sin uso: se instala primero y se restaura después. Reemplaza la base completa y borra los archivos actuales por los del respaldo. Detiene la aplicación y el worker, restaura, aplica las migraciones, los vuelve a levantar y corre la verificación. Sin marca, usa la última. Si todo sale bien dice «restauración <marca> verificada en <carpeta>». ⚠ difiere del spec: el programa no comprueba que la instalación esté vacía, así que un descuido restaura sobre una instalación con datos y los pierde (ver H-38). Fuente: spec §10, CA-10.
- **OPE-RN-10** Disponible (V0). Para ensayar una restauración, la instalación que recibe la copia se crea con el modo `rehearsal`. Así, aunque el respaldo traiga trabajos pendientes, no se manda ningún mensaje real ni correo. Hoy el programa no obliga a usar ese modo al restaurar (H-38). Fuente: spec §10, D-22, CA-10.
- **OPE-RN-11** Disponible (V0 y V9). Al terminar de restaurar se corre una verificación que imprime un resultado con «ok», la última migración, el conteo de filas clave y la lista de problemas. Detecta migraciones sin terminar («Hay migraciones sin terminar»), la falta de la fila única de empresa o de configuración («Faltan filas de empresa/configuración») y que no haya usuarios («No hay usuarios»). Ahora también compara la migración esperada cuando se le pide, comprueba que la huella de cada documento emitido listo coincida con su archivo, que exista un Propietario activo con contraseña y que se pueda leer un evento. Si hay problemas termina con error y la restauración no se da por verificada. Fuente: spec §10, CA-10; diseño V9 §4.
- **OPE-RN-12** Disponible (V0). La dirección `/api/health` responde sin iniciar sesión. Dice si la base responde, la última migración aplicada, la versión instalada, si está en mantenimiento y cuántos segundos hace que el worker dio señal de vida. Está «ok» (código 200) si la base responde y la señal tiene 300 segundos o menos y no reportó fallo; «degraded» (código 503) si falta, es más vieja o reportó fallo; «down» (código 503) si la base no responde. También informa la antigüedad del último vencimiento de apartados, pero eso no cambia el estado. Fuente: spec §10, §8.3.
- **OPE-RN-13** Disponible (V0). El worker da señal de vida cada minuto. El contenedor del worker se marca como no sano con el mismo criterio que la salud del sistema. Si el worker estuvo caído, cada tarea con horario que se perdió corre una sola vez al volver, no una por cada ejecución perdida. Fuente: spec §8.3, §10.
- **OPE-RN-14** Disponible (V0). Cada día a las 09:15 UTC el worker hace una limpieza: borra los registros de repetición de envíos de más de 30 días, las señales de vida de colas que nadie actualiza en 30 días y los archivos temporales de PDF de más de un día. No toca pagos, eventos, documentos ni auditoría. Fuente: spec §5.2 (I-10), §8.3.
- **OPE-RN-15** Disponible (V0). El respaldo de la base incluye también los trabajos pendientes del worker, las cuentas de acceso y los consecutivos de folios, porque todo vive en la misma base. Un trabajo se registra en la misma operación que el hecho que lo origina: si la operación falla, ni el hecho ni el trabajo quedan. Fuente: spec §10, §8.3, CA-21.
- **OPE-RN-16** Disponible (V0). Los registros de la aplicación salen en formato JSON por la salida estándar de cada contenedor, con ciertos campos de credenciales (contraseñas, tokens, secretos y cabeceras de sesión) ocultos como «[redactado]»; el operador los lee con los registros de Docker Compose. Las instalaciones creadas con `install.sh` no usan contraseñas por defecto, y no hay cuentas de servicio con acceso web. Si alguien pierde el acceso, el operador genera un enlace de un solo uso con `reset-access`. Fuente: spec §10, CA-22. Ver ACC-RN-12.
- **OPE-RN-17** Disponible (V9). Actualizar la versión tiene una ventana de mantenimiento (`upgrade.sh`). El operador la lanza desde su Mac; la actualización corre en el servidor aunque se corte la conexión, y `--seguir` vuelve a mostrar el avance. Mientras dura —unos minutos—, la aplicación muestra arriba «Estamos actualizando Cita Ágil. Puedes consultar, pero no guardar cambios. Vuelve en unos minutos.»: consultar sí, guardar no, y un intento de guardar dice «Estamos actualizando Cita Ágil. Inténtalo en unos minutos.». La ventana pausa el worker, respalda, aplica las migraciones, cambia la imagen, prueba la salud, la entrada y una lectura, y solo entonces reabre. Si algo falla antes de reabrir, vuelve sola a la versión y los datos anteriores. Si falla después de reabrir, no restaura sola: el operador concilia a mano. Fuente: spec §10, CA-24; diseño V9 §2.
- **OPE-RN-18** Disponible (V9). El servidor revisa cada 5 minutos la salud de cada instalación, el disco y el tiempo que lleva en mantenimiento; cada 15 minutos revisa lo que no se ve desde fuera (cola de avisos fallidos, avisos inciertos de más de 24 horas, documentos fallidos o faltantes) y la antigüedad del respaldo local y de la subida (menos de 26 horas). Avisa por WhatsApp al operador al pasar a falla, recuerda cada 2 horas y avisa al recuperarse. Un vigilante externo, en el hosting del operador, consulta cada instalación desde fuera, avisa tras dos fallas seguidas (y una sola vez si el VPS entero no responde), vigila el certificado y el respaldo en su propio disco, y manda un resumen diario. Ya no hay webhook en la aplicación. Fuente: spec §10, CA-10; diseño V9 §3.
- **OPE-RN-19** Planeado (sin entrega asignada; fuera de V9). La instalación de demostración será una más, con la misma imagen y el mismo código que producción, en el modo `rehearsal`, con un comando para cargar datos ficticios y otro para reiniciarla. Los datos de ejemplo nunca se mezclan con una empresa real. La decisión 1 del diseño de V9 la dejó fuera de esta entrega; hoy no existen el perfil ni los comandos, solo el modo `rehearsal`. Fuente: spec §10, D-22, D-24; diseño V9, decisión 1.
- **OPE-RN-20** Disponible (V9). Cada mes, el día 1, el servidor restaura el último respaldo de cada cliente desde el hosting en una instalación temporal `rehearsal`, corre la verificación completa y anota cuánto tardó y qué resultado dio, frente a los objetivos de pérdida máxima de 24 horas y recuperación en 2 horas. Si falla o tarda más de 2 horas, avisa. La prueba de humo de operación sigue corriendo en cada integración a `main` o cuando el cambio lleva la etiqueta `ops`. Fuente: spec §10, CA-10; diseño V9 §4.
- **OPE-RN-21** Disponible (V9). Tras una restauración real, `post-restore --backup-at <fecha>` cancela los avisos pendientes cuya hora ya pasó (motivo «restaurado»), borra los trabajos de aviso ya vencidos y lista los avisos que debían salir entre el respaldo y la restauración para que el operador decida si los reenvía. No toca los posteriores. Fuente: spec §10; diseño V9 §4.

## Límites actuales

- **Restaurar no comprueba que la instalación esté vacía** ni obliga al modo `rehearsal` (H-38).
- **El regreso a la versión anterior después de una falla que ya reabrió es manual**: no hay un botón ni un comando que lo haga solo.
- **La contraseña de cifrado es imprescindible**: si se pierde, los respaldos del hosting no se pueden abrir.
- **La contraseña que se pasa a `create-owner` queda en el historial del shell**; es una limitación conocida del comando.
- **Sin instalación de demostración** ni comandos `seed-demo` y `reset-demo`: quedaron fuera de V9.
- **No hay pantalla de operación**: lo que ve el usuario es el aviso de mantenimiento, los mensajes al guardar y `/api/health`; lo demás ocurre en la terminal del servidor y en el WhatsApp del operador.

## Dónde se ve

- En la Mac del operador: `release.sh` para publicar, `upgrade.sh` y `--seguir` para actualizar, `versiones.sh` para ver la flota, `ensayo-restauracion.sh` para el ensayo y `deploy-staging.sh` para staging. Pasos y argumentos: [Operación técnica](../tecnica/operacion.md#scripts-de-scriptsops).
- En la terminal del servidor: `install.sh`, `backup.sh`, `restore.sh` y el CLI (`create-owner`, `reset-access`, `verify-restore`, `post-restore`). Detalle: [Trabajos y comandos](../tecnica/trabajos.md#comandos-del-cli).
- En el navegador o con `curl`: `/api/health`.
- En la aplicación, durante una actualización: el aviso de la parte superior y el mensaje al intentar guardar.
- En el WhatsApp del operador: las alertas de `alerta.sh` y del vigilante externo.
- En el hosting: `vigia.php` y los respaldos cifrados de cada cliente.
- En Docker Compose: el estado de sano o no sano de cada contenedor y sus registros.

## Referencias

- Spec del producto §2.1, §5.2, §8.3, §10; decisiones D-22, D-24 (en [docs/decisions.md](../decisions.md)); criterios CA-10, CA-21, CA-22, CA-24.
- [Diseño de V9](../superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md): publicación, ventana, alertas y respaldos fuera del VPS.
- Plan maestro: [V0 (operación básica) y V9 (operación completa)](../superpowers/plans/2026-10-12-cita-agil-master-plan.md); tareas de V9 en el [plan de la entrega](../superpowers/plans/2026-11-03-v9-actualizaciones-controladas-implementation.md).
- Páginas relacionadas: [Operación técnica](../tecnica/operacion.md), [Trabajos y comandos](../tecnica/trabajos.md), [Acceso y equipo](acceso-y-equipo.md), [Configuración](configuracion.md).
- Hallazgos que afectan esta página: H-11 (los comandos de operador no llaman a `authorize`), H-13 (imagen) y H-38 (instalación y restauración), todos en [los hallazgos](../superpowers/plans/2026-10-21-documentacion-hallazgos.md).
- Pruebas por regla:
  - OPE-RN-02, OPE-RN-07, OPE-RN-09, OPE-RN-10, OPE-RN-11 y OPE-RN-20: `scripts/ops/ci-smoke.sh` (instala, respalda, restaura y verifica) y `tests/db/cli.test.ts` (la verificación).
  - OPE-RN-06: `tests/unit/config.test.ts` (modo `rehearsal`).
  - OPE-RN-12: `tests/db/health.test.ts`.
  - OPE-RN-13: `tests/db/worker-healthcheck.test.ts`, `tests/db/worker-schedules.test.ts`.
  - OPE-RN-14: `tests/db/maintenance-cleanup.test.ts`.
  - OPE-RN-15: `tests/db/pgboss-tx.test.ts`, `tests/db/receipt-issue.test.ts` (CA-21).
  - OPE-RN-17: `scripts/ops/ci-upgrade.sh`; pruebas del aviso de mantenimiento y de `proxy`.
  - OPE-RN-18: `scripts/ops/tests/` (marcas y retención) y `scripts/ops/hosting/vigia.test.sh`.
  - OPE-RN-21: `tests/db/cli-post-restore.test.ts`.
  - OPE-RN-01, OPE-RN-03, OPE-RN-04, OPE-RN-05, OPE-RN-08, OPE-RN-16 y OPE-RN-19: sin prueba automática propia; QA las cubrirá.
