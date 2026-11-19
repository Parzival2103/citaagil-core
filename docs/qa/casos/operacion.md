# Casos de QA: operación

> Estado: Disponible (V0); En construcción (QA-OPE-11 a QA-OPE-14, WhatsApp de la consola; QA-OPE-15, plantillas de la consola, sin ejecutar; QA-OPE-16 a QA-OPE-22, grupo de avisos de la consola, sin ejecutar; 1.2.0) · Revisado: 2026-11-17 contra `bc380a3`; QA-OPE-14 y QA-OPE-16 a QA-OPE-22: 2026-11-19 contra `8a17d81` · Fuente: spec §8.3, §10; catálogo de [operación](../../funciones/operacion.md); [operación técnica](../../tecnica/operacion.md) y [trabajos y comandos](../../tecnica/trabajos.md); [permisos](../permisos.md)

Casos para lo que el operador hace desde una terminal y no tiene pantalla: consultar la salud del sistema, instalar una empresa nueva, respaldar, restaurar y verificar. Solo se prueban aquí los casos de V0. La actualización con ventana de mantenimiento, la supervisión con alertas y el ensayo mensual ya existen (V9), pero todavía no tienen caso en esta página; la instalación de demostración quedó fuera de V9 y sigue planeada sin entrega asignada. Ningún rol de la aplicación interviene: el rol de estos casos es «Operador (terminal)», con acceso a una terminal en el repositorio.

Los casos 01 a 03 y 06 corren contra tu entorno local de [Preparación](../preparacion.md) (`pnpm dev` y `pnpm worker`, la aplicación en `http://localhost:3000`). Los casos 04, 05 y 07 a 10 piden Docker y una instalación limpia: marca «Escritorio» y prioridad normal, y no los corras en una instalación con datos reales. Esta página no trae direcciones de servidores, contraseñas ni claves; las contraseñas de prueba las eliges tú, de 10 o más caracteres, y no se anotan en ningún caso. Los puertos `3110` y `3111` son ejemplos: usa cualquiera que esté libre.

Los casos QA-OPE-11 a QA-OPE-14 son de la configuración de WhatsApp desde la consola (1.2.0, en construcción). Están escritos desde el diseño y el código y **no se han ejecutado**. El 11 y el 12 usan la consola de una instalación de prueba (staging) y, el 11, una instancia de prueba del proveedor; el 13 solo se recorre con la suite de shell.

### QA-OPE-01 — La salud del sistema, con todo en marcha

| Campo        | Valor                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                |
| Cubre        | [OPE-RN-12](../../funciones/operacion.md#reglas) · [OPE-RN-13](../../funciones/operacion.md#reglas) |
| Rol          | Operador (terminal)                                                                                 |
| Dispositivo  | Escritorio                                                                                          |
| Automatizado | parcial: `tests/db/health.test.ts`, `tests/db/worker-schedules.test.ts`                             |

**Precondición:** la base local arriba (`pnpm db:up`), la aplicación (`pnpm dev`) y el worker (`pnpm worker`) corriendo desde hace al menos un minuto.

**Pasos:**

1. En una terminal ejecuta `curl -i http://localhost:3000/api/health`.
2. Repite el comando cada 20 segundos, tres veces.
3. En el navegador, sin iniciar sesión, abre `http://localhost:3000/api/health`.

**Resultado esperado:** Paso 1: la respuesta es `200` y un JSON con `"status":"ok"`, `"db":"ok"`, `"migration"` con el nombre de la última migración, `"version":"dev"` (con `pnpm dev` siempre dice `dev`, H-41), `"workerHeartbeatAgeSec"` con un número pequeño y `"holdsExpireAgeSec"`. Paso 2: `workerHeartbeatAgeSec` sube y vuelve a bajar a cero cada minuto (el worker da señal de vida cada minuto); nunca pasa de unos 60 a 75 segundos. Paso 3: el navegador muestra el mismo JSON sin pedir inicio de sesión.

### QA-OPE-02 — Sin worker el sistema se degrada, y se recupera al volver

| Campo        | Valor                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                |
| Cubre        | [OPE-RN-12](../../funciones/operacion.md#reglas) · [OPE-RN-13](../../funciones/operacion.md#reglas) |
| Rol          | Operador (terminal)                                                                                 |
| Dispositivo  | Escritorio                                                                                          |
| Automatizado | parcial: `tests/db/health.test.ts` (degradado), `tests/db/worker-healthcheck.test.ts`               |

**Precondición:** el estado de QA-OPE-01. Tardarás unos 8 minutos.

**Pasos:**

1. Cierra el proceso del worker.
2. A los 3 minutos ejecuta `curl -i http://localhost:3000/api/health`.
3. A los 6 minutos ejecuta el mismo comando.
4. Arranca otra vez el worker (`pnpm worker`) y repite el comando cada 30 segundos hasta que cambie.

**Resultado esperado:** Paso 2: sigue `200`, `"status":"ok"` y `workerHeartbeatAgeSec` ronda 180; el límite es 300 segundos. Paso 3: `503`, `"status":"degraded"`, `workerHeartbeatAgeSec` mayor a 300, y `holdsExpireAgeSec` también creció. Paso 4: en uno o dos minutos vuelve `200`, `"status":"ok"` y las dos antigüedades bajan a unos pocos segundos: las tareas con horario que se perdieron corren una sola vez al volver, no una por cada ejecución perdida.

**Negativos:**

- Con la base de datos nueva y el worker que nunca corrió, `workerHeartbeatAgeSec` es `null` y el estado es `degraded`.

### QA-OPE-03 — Sin base de datos el sistema está caído

| Campo        | Valor                                            |
| ------------ | ------------------------------------------------ |
| Prioridad    | normal                                           |
| Cubre        | [OPE-RN-12](../../funciones/operacion.md#reglas) |
| Rol          | Operador (terminal)                              |
| Dispositivo  | Escritorio                                       |
| Automatizado | no                                               |

**Precondición:** el estado de QA-OPE-01, solo en tu base local de desarrollo (nunca en staging ni con datos reales).

**Pasos:**

1. Ejecuta `docker compose --profile dev stop postgres`.
2. Ejecuta `curl -i http://localhost:3000/api/health`.
3. Ejecuta `docker compose --profile dev start postgres`, espera unos segundos y repite el comando. Si el worker se cayó, arráncalo otra vez.

**Resultado esperado:** Paso 2: `503` y un JSON con `"status":"down"`, `"version":"dev"` y `"db":"error"`, sin migración ni antigüedades. Paso 3: la respuesta vuelve a `200` con `"status":"ok"`, o a `503` con `"status":"degraded"` mientras el worker no dé señal de vida.

### QA-OPE-04 — Instalar una empresa nueva

| Campo        | Valor                                                                                                                                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                                                                                                                                                       |
| Cubre        | [OPE-RN-01](../../funciones/operacion.md#reglas) · [OPE-RN-02](../../funciones/operacion.md#reglas) · [OPE-RN-03](../../funciones/operacion.md#reglas) · [OPE-RN-05](../../funciones/operacion.md#reglas) · [OPE-RN-13](../../funciones/operacion.md#reglas) |
| Rol          | Operador (terminal)                                                                                                                                                                                                                                          |
| Dispositivo  | Escritorio                                                                                                                                                                                                                                                   |
| Automatizado | parcial: `scripts/ops/ci-smoke.sh` (el trabajo `ops-smoke` de CI instala, respalda, restaura y verifica)                                                                                                                                                     |

**Precondición:** requiere Docker y una instalación limpia. Una carpeta de trabajo vacía (por ejemplo `~/instalaciones`) y un puerto libre. No uses un nombre que empiece con `citaagil` (ver QA-OPE-05).

**Pasos:**

1. En la raíz del repositorio ejecuta `docker build -t citaagil:prueba --build-arg APP_VERSION=prueba .`.
2. Ejecuta `PLAN=max MAX_VENUES=5 MAX_USERS=20 scripts/ops/install.sh ~/instalaciones/prueba-a citaagil:prueba http://127.0.0.1:3110 rehearsal` y espera hasta 60 segundos.
3. Ejecuta `ls -l ~/instalaciones/prueba-a`.
4. Entra a esa carpeta y ejecuta `docker compose --profile prod ps`. Espera un minuto y vuelve a ejecutarlo.
5. Ejecuta `curl -i http://127.0.0.1:3110/api/health`.
6. Abre `http://127.0.0.1:3110/login`. Busca un registro de usuarios nuevos. Escribe cualquier correo y contraseña y toca «Entrar».
7. Ejecuta `docker compose --profile prod run --rm --no-deps -e OPERATOR=tu-nombre web pnpm cli create-owner --email propietario@ejemplo.test --name "Propietario Ensayo" --password '<elige una contraseña de prueba>'`.
8. Entra con ese propietario y abre «Clientes» y «Salones».
9. Anota `shasum .env`, ejecuta de nuevo el comando del paso 2 y vuelve a ejecutar `shasum .env`.

**Resultado esperado:** Paso 2: termina con «instalación lista en» y la carpeta. Paso 3: la carpeta tiene su propio `docker-compose.yml` y un `.env` con permisos `-rw-------` (solo el dueño puede leerlo y escribirlo; `chmod 600`). Paso 4: hay tres servicios, `db`, `web` y `worker`; `web` publica solo en `127.0.0.1:3110`, `db` no publica ningún puerto, y `worker` pasa a «healthy» después de aproximadamente un minuto. Paso 5: `"version":"prueba"`; durante el primer minuto puede decir `degraded` hasta que el worker dé su primera señal, y después `200` y `"status":"ok"`. Paso 6: no hay forma de registrarse; «Correo o contraseña incorrectos». Paso 7: «Propietario creado:» con un identificador. Paso 8: entra; «Clientes» no tiene ninguno y «Salones» dice «Aún no hay salones. Crea el primero.»: ninguna instalación trae datos de ejemplo. Paso 9: el `.env` conserva exactamente el mismo contenido y el instalador vuelve a decir «instalación lista en».

**Limpieza:** `docker compose --profile prod down -v` en la carpeta de la instalación, y borrar la carpeta. Sin esto, la instalación de prueba sigue ocupando el puerto.

### QA-OPE-05 — El instalador se niega en una carpeta que se llama como la base de desarrollo

| Campo        | Valor                                            |
| ------------ | ------------------------------------------------ |
| Prioridad    | normal                                           |
| Cubre        | [OPE-RN-04](../../funciones/operacion.md#reglas) |
| Rol          | Operador (terminal)                              |
| Dispositivo  | Escritorio                                       |
| Automatizado | no                                               |

**Precondición:** requiere Docker y una instalación limpia: la imagen de QA-OPE-04, `citaagil:prueba`.

**Pasos:**

1. Ejecuta `PLAN=max MAX_VENUES=5 MAX_USERS=20 scripts/ops/install.sh ~/instalaciones/citaagil-prueba citaagil:prueba http://127.0.0.1:3112 rehearsal`.
2. Ejecuta `echo $?` justo después.
3. Entra a esa carpeta y ejecuta `docker compose --profile prod ps -a`.

**Resultado esperado:** Paso 1: el instalador dice «BLOCKED: el proyecto Compose es citaagil; no se toca el Postgres de desarrollo» y no deja la aplicación levantada. Paso 2: el código de salida es `1`. Paso 3: la base de esa carpeta aparece detenida y no hay `web` ni `worker`.

**Limpieza:** `docker compose --profile prod down -v` en esa carpeta y borrarla.

### QA-OPE-06 — Con la configuración inválida el proceso no arranca

| Campo        | Valor                                                                  |
| ------------ | ---------------------------------------------------------------------- |
| Prioridad    | normal                                                                 |
| Cubre        | [OPE-RN-06](../../funciones/operacion.md#reglas)                       |
| Rol          | Operador (terminal)                                                    |
| Dispositivo  | Escritorio                                                             |
| Automatizado | parcial: `tests/unit/config.test.ts` (la configuración, no el comando) |

**Precondición:** tu entorno local de Preparación con el `.env` copiado de `.env.example` (`APP_MODE=dev`). La base local arriba para el paso 3.

**Pasos:**

1. En la raíz del repositorio ejecuta `APP_MODE=invalido pnpm cli verify-restore`.
2. Ejecuta `WHATSAPP_PROVIDER=lebytek pnpm cli verify-restore`.
3. Ejecuta `APP_MODE=rehearsal WHATSAPP_PROVIDER=lebytek pnpm cli verify-restore`.

**Resultado esperado:** Paso 1: el comando termina con un error que empieza con «Configuración inválida:» y nombra `APP_MODE`. Paso 2: el error dice «Configuración inválida: WHATSAPP_PROVIDER=lebytek requiere LEBYTEK_API_URL, LEBYTEK_API_TOKEN y LEBYTEK_INSTANCE_ID». Paso 3: no hay error de configuración: con el modo `rehearsal` se fuerza el proveedor simulado de WhatsApp y el comando imprime el resultado de la verificación.

### QA-OPE-07 — Respaldar una instalación

| Campo        | Valor                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                                                 |
| Cubre        | [OPE-RN-07](../../funciones/operacion.md#reglas) · [OPE-RN-08](../../funciones/operacion.md#reglas) · [OPE-RN-15](../../funciones/operacion.md#reglas) |
| Rol          | Operador (terminal)                                                                                                                                    |
| Dispositivo  | Escritorio                                                                                                                                             |
| Automatizado | parcial: `scripts/ops/ci-smoke.sh` (el trabajo `ops-smoke` de CI respalda y restaura)                                                                  |

**Precondición:** requiere Docker y una instalación limpia: la de QA-OPE-04, `~/instalaciones/prueba-a`, con el propietario creado, un cliente «Ana Ejemplo», un evento Apartado con la línea de `15000` y un abono de `1000` cuyo recibo ya está en «Descargar» (el worker de esa instalación genera los PDF). Una carpeta de destino vacía, por ejemplo `~/respaldos-prueba`.

**Pasos:**

1. Ejecuta `scripts/ops/backup.sh ~/instalaciones/prueba-a ~/respaldos-prueba`.
2. Ejecuta `ls -l ~/respaldos-prueba` y `cat ~/respaldos-prueba/LATEST`.
3. En la aplicación de esa instalación, entra como propietario y busca en «Empresa», «Apariencia», «Salones» y «Equipo» una opción para respaldar o programar respaldos.
4. Detén la base (`docker compose --profile prod stop db`, desde la carpeta de la instalación) y repite el paso 1. Vuelve a levantarla con `docker compose --profile prod start db`.

**Resultado esperado:** Paso 1: «respaldo» con una marca de tiempo (por ejemplo `20261021T153000Z`) «en» la carpeta de destino. Paso 2: hay un archivo `db-<marca>.dump`, uno `files-<marca>.tgz` y un `LATEST` cuyo contenido es esa marca. Paso 3: no hay ninguna opción: la aplicación no agenda respaldos, no borra los viejos, no los copia a otro lugar y no avisa si pasan días sin respaldar; el operador lo programa en el servidor. Paso 4: el comando falla y no imprime la línea «respaldo … en …»; el respaldo necesita la base encendida.

### QA-OPE-08 — Restaurar un respaldo en una instalación nueva

| Campo        | Valor                                                                                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                              |
| Cubre        | [OPE-RN-09](../../funciones/operacion.md#reglas) · [OPE-RN-10](../../funciones/operacion.md#reglas) · [OPE-RN-11](../../funciones/operacion.md#reglas) · [OPE-RN-15](../../funciones/operacion.md#reglas) · CA-10 |
| Rol          | Operador (terminal)                                                                                                                                                                                               |
| Dispositivo  | Escritorio                                                                                                                                                                                                        |
| Automatizado | parcial: `scripts/ops/ci-smoke.sh` (el trabajo `ops-smoke` de CI), `tests/db/cli.test.ts`                                                                                                                         |

**Precondición:** requiere Docker y una instalación limpia: el respaldo de QA-OPE-07 y una segunda instalación recién creada y sin uso: `PLAN=max MAX_VENUES=5 MAX_USERS=20 scripts/ops/install.sh ~/instalaciones/prueba-b citaagil:prueba http://127.0.0.1:3111 rehearsal` (mismo modo `rehearsal`, que impide mandar mensajes o correos reales). No restaures sobre una instalación con datos: el script no lo comprueba y los perdería (H-38). Un `.env` que ya existe necesita las líneas `PLAN`, `MAX_VENUES` y `MAX_USERS` antes del siguiente despliegue, o el proceso no arranca.

**Pasos:**

1. Ejecuta `scripts/ops/restore.sh ~/instalaciones/prueba-b ~/respaldos-prueba`.
2. Lee lo que imprime el comando al terminar.
3. Abre `http://127.0.0.1:3111/login` y entra con el correo y la contraseña del propietario de `prueba-a`.
4. Abre el evento de Ana Ejemplo, «Pagos», y toca «Descargar» en el recibo.
5. Registra un abono de `100` y mira el folio de su recibo.
6. Ejecuta `curl -i http://127.0.0.1:3111/api/health`.

**Resultado esperado:** Paso 1: el comando detiene `web` y `worker`, restaura, aplica migraciones, los vuelve a levantar y corre la verificación. Paso 2: imprime un JSON con `"ok": true`, la última migración y el conteo de filas, y termina con «restauración» y la marca «verificada en» la carpeta. Paso 3: entra; las cuentas de acceso vinieron en el respaldo. Paso 4: el evento, el abono y el recibo están, y el PDF se abre: los archivos se restauraron junto con la base. Paso 5: el folio es el siguiente al último recibo (por ejemplo `R-000002` si el primero fue `R-000001`): los consecutivos de folios también se respaldaron. Paso 6: `200` o, durante el primer minuto, `503` con `degraded`.

**Limpieza:** `docker compose --profile prod down -v` en las dos carpetas de instalación y borrar las carpetas y `~/respaldos-prueba`.

### QA-OPE-09 — La verificación de una base restaurada detecta problemas

| Campo        | Valor                                                                  |
| ------------ | ---------------------------------------------------------------------- |
| Prioridad    | normal                                                                 |
| Cubre        | [OPE-RN-11](../../funciones/operacion.md#reglas)                       |
| Rol          | Operador (terminal)                                                    |
| Dispositivo  | Escritorio                                                             |
| Automatizado | parcial: `tests/db/cli.test.ts` (la verificación con la base en orden) |

**Precondición:** requiere Docker y una instalación limpia: una instalación recién creada con `install.sh` (como en QA-OPE-04, pasos 1 y 2, en `~/instalaciones/prueba-c` con el puerto `3113`) y sin `create-owner`.

**Pasos:**

1. En la carpeta de esa instalación ejecuta `docker compose --profile prod run --rm --no-deps web pnpm cli verify-restore`.
2. Ejecuta `echo $?` justo después.
3. Ejecuta `create-owner` como en QA-OPE-04, paso 7, y repite el paso 1.
4. Ejecuta `echo $?`.

**Resultado esperado:** Paso 1: un JSON con `"ok": false` y, en `"problems"`, «No hay usuarios» (y, si a la instalación nueva todavía le falta su fila de empresa y configuración, «Faltan filas de empresa/configuración»). Paso 2: el código de salida es `2`. Paso 3 y 4: `"ok": true`, `"problems"` vacío y código `0`.

**Limpieza:** `docker compose --profile prod down -v` en la carpeta y borrarla.

### QA-OPE-10 — Los registros del sistema salen en JSON y sin contraseñas

| Campo        | Valor                                            |
| ------------ | ------------------------------------------------ |
| Prioridad    | normal                                           |
| Cubre        | [OPE-RN-16](../../funciones/operacion.md#reglas) |
| Rol          | Operador (terminal)                              |
| Dispositivo  | Escritorio                                       |
| Automatizado | parcial: `tests/unit/logger.test.ts`             |

**Precondición:** requiere Docker y una instalación limpia: la instalación de QA-OPE-04 con su propietario.

**Pasos:**

1. En la pantalla de acceso de esa instalación, escribe el correo del propietario y una contraseña equivocada que inventes ahora y anotas aparte, y toca «Entrar». Después entra con la contraseña correcta.
2. En la carpeta de la instalación ejecuta `docker compose --profile prod logs --tail=50 web`.
3. Ejecuta `docker compose --profile prod logs web | grep -c '<la contraseña equivocada que anotaste>'`.
4. Intenta entrar con un correo genérico de administrador (por ejemplo `admin@ejemplo.test`) y escribe tres contraseñas inventadas de 10 caracteres o más; toca «Entrar» con cada una.

**Resultado esperado:** Paso 2: cada línea es un JSON (con nivel, hora y mensaje). Paso 3: el conteo es `0`: la contraseña no aparece en los registros; los campos de credenciales (contraseñas, tokens, secretos, cabeceras de sesión) salen ocultos como «[redactado]» cuando llegan a registrarse. Paso 4: «Correo o contraseña incorrectos» en los tres intentos: la instalación no trae cuentas ni contraseñas por defecto.

### QA-OPE-11 — La consola configura el WhatsApp de una instalación y no deja ver el token

| Campo        | Valor                                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                             |
| Cubre        | [MSG-RN-25](../../funciones/mensajes-whatsapp.md#reglas) · [WhatsApp de una instalación](../../tecnica/operacion.md#whatsapp-de-una-instalación) |
| Rol          | Operador (consola del servidor)                                                                                                                  |
| Dispositivo  | Escritorio                                                                                                                                       |
| Automatizado | parcial: `scripts/ops/consola-servidor.test.mjs` y `scripts/ops/tests/whatsapp-remote.test.sh`                                                   |

**Precondición:** la consola abierta por túnel ssh en una instalación de prueba (staging) con respaldo reciente de su `.env`. Una instancia de Green API de prueba (o de Lebytek) con su URL, su número de instancia y su token, que escribes tú y no se anotan en el caso. No lo corras en una instalación con clientes reales.

**Pasos:**

1. En la ficha de la instalación, en la sección «WhatsApp», lee el proveedor, la instancia y el estado actuales.
2. Elige «Green API», escribe la URL, la instancia y el token, y toca para revisar.
3. Lee la pantalla de revisión y toca «Ejecutar».
4. Cuando termine el trabajo, abre su bitácora y vuelve a la ficha.
5. En el servidor, revisa que `.env.antes-whatsapp` existe y que el trabajo no guardó el token: `grep -c '<el token>' /var/log/citaagil/consola/*-whatsapp-*` (la bitácora y su `datos.json`).
6. Abre la pantalla de Configuración → WhatsApp de esa instalación como Propietario.

**Resultado esperado:** Paso 1: la ficha muestra proveedor e instancia (nunca el token). Paso 3: la revisión muestra el cliente, el proveedor, la URL, la instancia y el token enmascarado (`••••` y sus últimos 4), y dice que los datos pasan por la entrada estándar. Paso 4: el trabajo termina en 0 con «RESULTADO: whatsapp greenapi · …»; la bitácora enseña el token enmascarado y nunca completo; la ficha muestra «Green API», la instancia y el estado de conexión («esperando QR» o «conectado»). Paso 5: el archivo existe y todos los conteos dan `0`. Paso 6: la pantalla muestra el estado y el proveedor correctos (QA-MSG-22 y QA-MSG-23). La página del trabajo no ofrece «Reintentar con los mismos datos».

**Negativos:**

- Si en el paso 3 reinicias la consola antes de tocar «Ejecutar», la pantalla dice «Vuelve a escribir el token» (410) y no corre nada.

### QA-OPE-12 — La consola rechaza datos inválidos de WhatsApp sin tocar el `.env`

| Campo        | Valor                                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                                           |
| Cubre        | [MSG-RN-25](../../funciones/mensajes-whatsapp.md#reglas) · [WhatsApp de una instalación](../../tecnica/operacion.md#whatsapp-de-una-instalación) |
| Rol          | Operador (consola del servidor)                                                                                                                  |
| Dispositivo  | Escritorio                                                                                                                                       |
| Automatizado | parcial: `scripts/ops/consola-acciones.test.mjs` y `scripts/ops/tests/whatsapp-remote.test.sh`                                                   |

**Precondición:** la consola abierta en una instalación de prueba.

**Pasos:**

1. En la sección «WhatsApp» elige «Green API» y escribe una instancia con letras, una URL `http://` o un token de menos de 8 caracteres. Toca para revisar.
2. Repite con un token que lleve un espacio o una comilla.
3. Intenta configurar un cliente con nombre reservado (por ejemplo `staging2`).

**Resultado esperado:** Pasos 1 y 2: la consola rechaza el dato, dice qué campo falla sin repetir el valor escrito y no ofrece «Ejecutar»; al volver, el campo del token está vacío. Paso 3: la consola rechaza el nombre y no corre nada; solo `staging` y los clientes válidos se aceptan. El `.env` de la instalación no cambia. Si el dato llegara al script, este sale con 2 y escribe «RESULTADO: sin cambios (…)».

### QA-OPE-13 — Si la app no sana con el proveedor nuevo, el script vuelve al `.env` anterior

| Campo        | Valor                                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                             |
| Cubre        | [MSG-RN-25](../../funciones/mensajes-whatsapp.md#reglas) · [WhatsApp de una instalación](../../tecnica/operacion.md#whatsapp-de-una-instalación) |
| Rol          | Operador (terminal)                                                                                                                              |
| Dispositivo  | Escritorio                                                                                                                                       |
| Automatizado | parcial: `scripts/ops/tests/whatsapp-remote.test.sh` (con Docker simulado)                                                                       |

**Precondición:** una instalación de ensayo con Docker (no una con clientes). Hay que lograr que `web` no sane tras la recreación, por ejemplo deteniendo la base de datos de esa instalación justo antes de tocar «Ejecutar» o usando la suite de shell.

**Pasos:**

1. Anota el contenido de `WHATSAPP_PROVIDER` en el `.env` de la instalación.
2. Configura WhatsApp desde la consola con la base detenida.
3. Revisa la bitácora del trabajo, el `.env` y los mensajes de alerta.

**Resultado esperado:** el trabajo termina con código 4 («no sanó; volvió al .env anterior»); el `.env` conserva el proveedor anotado en el paso 1; la bitácora dice si la instalación sanó con el `.env` anterior; hay una alerta «FALLA whatsapp …» por `alerta.sh`; el token no aparece en ninguna de las tres cosas. Esta prueba no se ha ejecutado a mano: la suite `scripts/ops/tests/whatsapp-remote.test.sh` la recorre con Docker simulado.

### QA-OPE-14 — `pnpm cli whatsapp status` dice el estado sin revelar secretos

| Campo        | Valor                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                    |
| Cubre        | [MSG-RN-24](../../funciones/mensajes-whatsapp.md#reglas) · [comandos del CLI](../../tecnica/trabajos.md#comandos-del-cli) |
| Rol          | Operador (terminal)                                                                                                       |
| Dispositivo  | Escritorio                                                                                                                |
| Automatizado | sí: `tests/unit/cli-whatsapp.test.ts`                                                                                     |

**Precondición:** el entorno local de [Preparación](../preparacion.md) (`WHATSAPP_PROVIDER=fake`).

**Pasos:**

1. Ejecuta `pnpm cli whatsapp status` y luego `pnpm cli whatsapp status --json`.
2. Con `WHATSAPP_PROVIDER=greenapi` y sin las tres variables de Green API, vuelve a ejecutar el comando.
3. Ejecuta `pnpm cli whatsapp` sin la palabra `status` ni `group-test`.

**Resultado esperado:** Paso 1: una línea «Proveedor: fake · estado: connected» y, con `--json`, un objeto de una línea con `v`, `provider`, `instance`, `state`, `detail` y `group`; sale con código 0; ni el token ni un código QR aparecen. Sin `WHATSAPP_GROUP_ID`, el texto trae una segunda línea «Grupo: sin grupo» y el JSON, `"group":null`; con el grupo configurado, «Grupo: <id>» y el id en `group`. Paso 2: sale con código 1 y el mensaje, en español, nombra las variables que faltan sin mostrar valores. Paso 3: «Uso: cli whatsapp <status [--json]|group-test>» y código 1.

### QA-OPE-15 — Desde la consola: traer, subir, vista previa y publicar una plantilla

| Campo        | Valor                                                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                     |
| Cubre        | [OPE-RN-26](../../funciones/operacion.md#reglas) · [DCM-RN-24](../../funciones/documentos.md#reglas) · [DCM-RN-28](../../funciones/documentos.md#reglas) |
| Rol          | Operador (consola)                                                                                                                                       |
| Dispositivo  | Escritorio                                                                                                                                               |
| Automatizado | parcial: `scripts/ops/consola-*.test.mjs`, `scripts/ops/tests/plantillas-remote.test.sh`                                                                 |

**Estado:** no ejecutado (1.2.0; falta la puerta en el VPS).

**Precondición:** la consola abierta por túnel (`ssh -L 3099:localhost:3099 lebytek-vps`) con los scripts actualizados (`subir-ops.sh`) y una instalación de prueba con documentos (staging). El contrato de ejemplo en tu equipo.

**Pasos:**

1. En la ficha de la instalación, sección «Documentos», fila Contrato, pulsa «Traer la actual».
2. Pulsa «Descargar ejemplo» y guarda `plantilla.txt` y `datos.json`.
3. Sube los dos en «Subir Contrato». Después sube un `datos.json` que no sea JSON válido.
4. Pulsa «Vista previa» y, al terminar, «Descargar PDF de prueba».
5. Sube un `plantilla.txt` con una variable inexistente y pulsa «Publicar».
6. Sube de nuevo el ejemplo bueno, pulsa «Publicar» y, en la revisión, «Ejecutar».
7. Mira la fila Contrato.

**Resultado esperado:** Paso 1: el trabajo termina en 0 y la fila dice los archivos que hay. Paso 3: el JSON inválido se rechaza con error y no cambia lo ya subido. Paso 4: el PDF de prueba trae la empresa real y datos ficticios. Paso 5: la revisión muestra el error con su línea y no ofrece «Ejecutar». Paso 6: la revisión dice que la plantilla es válida; «Ejecutar» publica. Paso 7: «Activa: versión n+1 (formato 2)».

### QA-OPE-16 — La consola guarda el grupo de avisos de una instalación

| Campo        | Valor                                                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                    |
| Cubre        | [MSG-RN-27](../../funciones/mensajes-whatsapp.md#reglas) · [El grupo de avisos](../../tecnica/operacion.md#el-grupo-de-avisos)          |
| Rol          | Operador (consola del servidor)                                                                                                         |
| Dispositivo  | Escritorio                                                                                                                              |
| Automatizado | parcial: `scripts/ops/consola-acciones.test.mjs`, `scripts/ops/consola-servidor.test.mjs` y `scripts/ops/tests/whatsapp-remote.test.sh` |

**Estado:** no ejecutado (1.2.0; falta correrlo contra una instalación real).

**Precondición:** la consola abierta por túnel ssh con los scripts actualizados (`subir-ops.sh`) y una instalación de prueba (staging) con `WHATSAPP_PROVIDER=greenapi` y sin grupo. Un grupo de WhatsApp de prueba cuyo número de instancia sea miembro; su id (`<dígitos>@g.us`, por ejemplo `120363430624584328@g.us`) copiado del panel de Green API. No lo corras en una instalación con clientes reales.

**Pasos:**

1. En la ficha de la instalación, sección «WhatsApp», lee la línea «Grupo de avisos».
2. En «Grupo de avisos» pega el id y toca «Guardar grupo».
3. Lee la pantalla de revisión y toca «Ejecutar».
4. Cuando termine el trabajo, abre su bitácora y vuelve a la ficha.
5. En el servidor, revisa el `.env` de la instalación: `grep -E '^(WHATSAPP_GROUP_ID|WHATSAPP_PROVIDER)=' .env` y que existe `.env.antes-whatsapp`.

**Resultado esperado:** Paso 1: «Grupo de avisos: sin grupo». Paso 3: la revisión dice «Grupo de avisos: <id> de <cliente>», avisa que el `.env` cambia y que web y worker se recrean (un momento sin servicio) con vuelta al `.env` anterior si no sana, y muestra el comando `whatsapp-remote.sh <cliente>` con la nota de que el id va por la entrada estándar. Paso 4: el trabajo termina en 0 con «RESULTADO: grupo <id> · whatsapp …»; la bitácora dice «WHATSAPP_GROUP_ID=<id>»; la ficha muestra el id. Paso 5: el `.env` trae `WHATSAPP_GROUP_ID=<id>` y el mismo `WHATSAPP_PROVIDER`; las variables de Green API no cambiaron; `.env.antes-whatsapp` existe. Guardar el grupo no manda ningún mensaje al grupo.

### QA-OPE-17 — La consola rechaza un id de grupo inválido sin tocar el `.env`

| Campo        | Valor                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                         |
| Cubre        | [MSG-RN-27](../../funciones/mensajes-whatsapp.md#reglas) · [El grupo de avisos](../../tecnica/operacion.md#el-grupo-de-avisos) |
| Rol          | Operador (consola del servidor)                                                                                                |
| Dispositivo  | Escritorio                                                                                                                     |
| Automatizado | parcial: `scripts/ops/consola-acciones.test.mjs` y `scripts/ops/tests/whatsapp-remote.test.sh`                                 |

**Estado:** no ejecutado (1.2.0).

**Precondición:** la consola abierta en una instalación de prueba con `WHATSAPP_PROVIDER=greenapi`.

**Pasos:**

1. En «Grupo de avisos» escribe `120363430624584328` (sin `@g.us`) y toca «Guardar grupo».
2. Repite con `abc@g.us`, con `123@g.us` (menos de 8 dígitos), con `120363430624584328@c.us` y con la caja vacía.
3. En el servidor, anota `grep WHATSAPP_GROUP_ID .env` antes y después.

**Resultado esperado:** Pasos 1 y 2: la consola rechaza el dato con «grupo inválido: «…» (dígitos y termina en @g.us)», no ofrece «Ejecutar» y no lanza ningún trabajo. Paso 3: el `.env` no cambió y los contenedores no se recrearon. Si un valor inválido llegara al script (por ejemplo, a mano con `WHATSAPP_GROUP_ID=<valor>` por la entrada estándar), el script sale con 2 y escribe «RESULTADO: sin cambios (WHATSAPP_GROUP_ID debe ser un id de grupo (dígitos y termina en @g.us) o -)».

### QA-OPE-18 — La consola quita el grupo de avisos

| Campo        | Valor                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                         |
| Cubre        | [MSG-RN-27](../../funciones/mensajes-whatsapp.md#reglas) · [El grupo de avisos](../../tecnica/operacion.md#el-grupo-de-avisos) |
| Rol          | Operador (consola del servidor)                                                                                                |
| Dispositivo  | Escritorio                                                                                                                     |
| Automatizado | parcial: `scripts/ops/consola-acciones.test.mjs` y `scripts/ops/tests/whatsapp-remote.test.sh`                                 |

**Estado:** no ejecutado (1.2.0).

**Precondición:** una instalación de prueba con el grupo guardado (QA-OPE-16).

**Pasos:**

1. En «Grupo de avisos» toca «Quitar grupo».
2. Lee la revisión y toca «Ejecutar».
3. Cuando termine, mira la bitácora, la ficha y, en el servidor, `grep WHATSAPP_GROUP_ID .env`.

**Resultado esperado:** Paso 2: la revisión dice «Se quita el grupo de avisos de <cliente>» y avisa que web y worker se recrean. Paso 3: el trabajo termina en 0 con «RESULTADO: grupo quitado · whatsapp …»; la ficha dice «Grupo de avisos: sin grupo»; el `.env` ya no tiene `WHATSAPP_GROUP_ID` y conserva el proveedor y las variables de Green API. Quitar un grupo que no existía también sale en 0.

### QA-OPE-19 — Con Lebytek, guardar un grupo se rechaza y no toca nada

| Campo        | Valor                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                           |
| Cubre        | [MSG-RN-27](../../funciones/mensajes-whatsapp.md#reglas) · [El grupo de avisos](../../tecnica/operacion.md#el-grupo-de-avisos) |
| Rol          | Operador (consola del servidor)                                                                                                |
| Dispositivo  | Escritorio                                                                                                                     |
| Automatizado | parcial: `scripts/ops/tests/whatsapp-remote.test.sh`                                                                           |

**Estado:** no ejecutado (1.2.0).

**Precondición:** una instalación de prueba con `WHATSAPP_PROVIDER=lebytek` (con sus tres variables ya configuradas) y sin grupo.

**Pasos:**

1. En «Grupo de avisos» escribe un id válido (`120363430624584328@g.us`) y toca «Guardar grupo».
2. En la revisión toca «Ejecutar».
3. Mira la bitácora y el `.env`. Anota si los contenedores `web` y `worker` se recrearon (`docker ps`, tiempo de actividad).
4. Toca «Quitar grupo» y ejecútalo.

**Resultado esperado:** Paso 1: la revisión sí se muestra (la consola no conoce el proveedor al validar). Paso 2: el trabajo termina en 2 con «RESULTADO: sin cambios (los grupos solo funcionan con Green API)». Paso 3: el `.env` no cambió, no se creó `.env.antes-whatsapp` por este intento y los contenedores no se recrearon. Paso 4: quitar sí se permite con Lebytek y termina en 0.

### QA-OPE-20 — Si la app no sana tras guardar el grupo, el script vuelve al `.env` anterior

| Campo        | Valor                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                           |
| Cubre        | [MSG-RN-27](../../funciones/mensajes-whatsapp.md#reglas) · [El grupo de avisos](../../tecnica/operacion.md#el-grupo-de-avisos) |
| Rol          | Operador (terminal)                                                                                                            |
| Dispositivo  | Escritorio                                                                                                                     |
| Automatizado | parcial: `scripts/ops/tests/whatsapp-remote.test.sh` (con Docker simulado)                                                     |

**Estado:** no ejecutado a mano (1.2.0); la suite de shell lo recorre con Docker simulado.

**Precondición:** una instalación de ensayo con Docker (no una con clientes) con `WHATSAPP_PROVIDER=greenapi` y, opcionalmente, un grupo ya guardado. Hay que lograr que `web` no sane tras la recreación, por ejemplo deteniendo la base de datos de esa instalación justo antes de tocar «Ejecutar», o usar la suite de shell.

**Pasos:**

1. Anota `grep WHATSAPP_GROUP_ID .env` (puede no existir).
2. Guarda un id de grupo desde la consola con la base detenida.
3. Revisa la bitácora del trabajo, el `.env` y los mensajes de alerta.

**Resultado esperado:** el trabajo termina con código 4 («no sanó con el grupo de avisos; de vuelta en el .env anterior»); el `.env` conserva lo anotado en el paso 1 (sin la variable, o con el grupo anterior); la bitácora dice si la instalación sanó con el `.env` anterior; hay una alerta «FALLA whatsapp <cliente>: la app no sanó con el grupo de avisos; de vuelta en el .env anterior» por `alerta.sh`. Los tokens no aparecen en ninguna de las tres cosas.

### QA-OPE-21 — «Enviar prueba» manda el mensaje al grupo sin recrear nada

| Campo        | Valor                                                                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                            |
| Cubre        | [MSG-RN-27](../../funciones/mensajes-whatsapp.md#reglas) · [El grupo de avisos](../../tecnica/operacion.md#el-grupo-de-avisos) · [comandos del CLI](../../tecnica/trabajos.md#comandos-del-cli) |
| Rol          | Operador (consola del servidor)                                                                                                                                                                 |
| Dispositivo  | Escritorio                                                                                                                                                                                      |
| Automatizado | parcial: `scripts/ops/tests/grupo-prueba-remote.test.sh`, `scripts/ops/consola-acciones.test.mjs` y `tests/unit/cli-whatsapp.test.ts`                                                           |

**Estado:** no ejecutado (1.2.0; falta correrlo con Green API y un grupo real).

**Precondición:** una instalación de prueba (staging) con Green API conectada y el grupo guardado (QA-OPE-16). Tú tienes el grupo abierto en WhatsApp.

**Pasos:**

1. En la ficha, sección «Grupo de avisos», toca «Enviar prueba».
2. Espera a que termine el trabajo y abre su bitácora.
3. Mira el grupo en WhatsApp.
4. En el servidor, revisa que el `.env` no cambió y el tiempo de actividad de `web` y `worker` (`docker ps`).

**Resultado esperado:** Paso 1: no hay pantalla de revisión; la consola lanza el trabajo directo. Paso 2: termina en 0 con «RESULTADO: aceptado: el mensaje de prueba salió al grupo»; el token no aparece. Paso 3: llega el mensaje «Avisos de Cita Ágil conectados». Paso 4: el `.env` no cambió y los contenedores no se recrearon. La prueba no crea una fila de aviso del sistema.

**Negativos:**

- Con el número de la instancia fuera del grupo, o con el grupo borrado, el trabajo termina en 1 con «RESULTADO: rechazado (…)» y su página ofrece «Reintentar».
- Si otro comando del CLI ocupa la instalación (la consola refrescando métricas), el trabajo termina en 3 («sin cambios …; vuelve a intentarlo») y no manda nada.

### QA-OPE-22 — «Enviar prueba» sin grupo configurado no manda nada

| Campo        | Valor                                                                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                                                          |
| Cubre        | [MSG-RN-27](../../funciones/mensajes-whatsapp.md#reglas) · [El grupo de avisos](../../tecnica/operacion.md#el-grupo-de-avisos) · [comandos del CLI](../../tecnica/trabajos.md#comandos-del-cli) |
| Rol          | Operador (consola del servidor y terminal)                                                                                                                                                      |
| Dispositivo  | Escritorio                                                                                                                                                                                      |
| Automatizado | parcial: `scripts/ops/tests/grupo-prueba-remote.test.sh` y `tests/unit/cli-whatsapp.test.ts`                                                                                                    |

**Estado:** no ejecutado (1.2.0).

**Precondición:** una instalación de prueba sin `WHATSAPP_GROUP_ID`. Para el paso 3, el entorno local de [Preparación](../preparacion.md) (`WHATSAPP_PROVIDER=fake`).

**Pasos:**

1. En la ficha toca «Enviar prueba».
2. Abre la bitácora del trabajo.
3. En local, ejecuta `pnpm cli whatsapp group-test` sin `WHATSAPP_GROUP_ID` y vuelve a ejecutarlo con `WHATSAPP_GROUP_ID=120363430624584328@g.us`.

**Resultado esperado:** Pasos 1 y 2: el trabajo termina en 1 con «RESULTADO: sin grupo configurado» y su página ofrece «Reintentar»; no sale ningún mensaje. Paso 3: sin grupo, escribe «Sin grupo configurado» en la salida de error y sale con 1; con el grupo y el proveedor simulado, imprime «accepted» y sale con 0.
