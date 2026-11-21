# Preparación del entorno de prueba

> Estado: Disponible (V0–V4) · Revisado: 2026-11-19 contra `62845af` · Fuente: spec §4.4, §10; `README.md`, `src/cli/`, pantallas de Configuración

Esta página deja listo el entorno para ejecutar los casos de QA: un usuario por rol, dos salones y un cliente. No hay semilla de los datos de estos casos (la instalación demo y `seed-demo` quedaron fuera de V9 y no existen), así que todo se captura a mano desde la aplicación. Para revisar pantallas con volumen existe la semilla local de desarrollo (`pnpm seed:local -- --profile metrics`, ver [operación](../tecnica/operacion.md#semilla-y-vaciado-locales)), pero no crea los nombres de estos casos. Para probar el asistente desde cero, `pnpm wipe:local` deja la instalación como recién creada y el Propietario vuelve a `/empezar`. Los casos usan los nombres de aquí («Salón Jardín Demo», «Ana Ejemplo»); si cambias un nombre, cámbialo también al leer el caso.

Prueba siempre en dos tamaños: móvil (390×844) y escritorio (1280 o más). Si algo de esta página no se puede hacer desde la interfaz, lo dice y marca los casos afectados como «requiere esperar o datos preparados».

## 1. Requisitos y arranque local

1. Instala los requisitos y arranca la aplicación con los pasos de [Arranque del README](../../README.md#arranque). No se copian aquí. El plan no se elige en la pantalla: son tres variables del entorno, `PLAN`, `MAX_VENUES` y `MAX_USERS`. Sin ellas, o si no cuadran con la tabla, el proceso no arranca. El ejemplo local y estos casos, salvo que el caso diga otra cosa, usan Max:

   | Plan    | `PLAN`    | `MAX_VENUES` | `MAX_USERS` |
   | ------- | --------- | -----------: | ----------: |
   | Starter | `starter` |            1 |           3 |
   | Plus    | `plus`    |            3 |           8 |
   | Max     | `max`     |            5 |          20 |

   Por encima de Max, cada paso suma 1 salón y 6 usuarios (`5+n` y `20+6n`) con las mismas áreas de Max. Otra combinación no arranca. Para probar Starter o Plus, arranca de nuevo con esas tres variables (en la terminal ganan sobre el `.env`). Starter solo admite 1 salón: los dos salones de la sección 3 son para Plus o Max. El Propietario cuenta en el tope de usuarios.

2. Deja corriendo **`pnpm worker`** en otro proceso, mientras pruebas. Sin él, un apartado sin abono no vence solo, un evento confirmado no pasa a Realizado y los PDF de recibos, contratos y estados de cuenta se quedan en «Generando…» (CAL-RN-23, DCM-RN-12). `/api/health` también lo señala: sin worker dice `degraded`.
3. Antes de la primera reserva, revisa la zona horaria en Empresa. Queda fija desde que se aparta o se bloquea por primera vez (CFG-RN-04).

## 2. Un usuario por rol

Necesitas tres usuarios, uno por rol, con la contraseña de prueba que tú elijas (al menos 10 caracteres; no reutilices una contraseña real). Anota correos y contraseñas fuera del repositorio.

**Propietario.** Se crea por consola, porque no hay registro desde la pantalla (ACC-RN-08, ACC-RN-09). Es el primer paso, antes de abrir la aplicación. Con la base migrada:

```bash
OPERATOR=tu-nombre pnpm cli create-owner --email <correo de prueba> --name "Propietario Prueba" --password '<elige una contraseña de prueba>'
```

Detalle del comando y de sus mensajes en [comandos del CLI](../tecnica/trabajos.md#comandos-del-cli). Si ya existe un propietario, el comando lo dice y no crea otro.

**Asistente de arranque.** En una instalación nueva, el primer acceso del Propietario abre el asistente (`/empezar`), no Inicio. Recórrelo con los datos de esta página: empresa, «Salón Jardín Demo» como primer salón y las políticas tal como vienen. En Plus y Max, deja Catálogo y Equipo con «Hacerlo después» y sigue con los apartados 2 y 3. Al terminar, Inicio muestra la franja «Primeros pasos», que no estorba los casos. El asistente tiene sus propios casos en [Onboarding](casos/onboarding.md) (CFG-RN-23).

**Administrador y Vendedor.** Los crea el Propietario desde la aplicación. Para poder asignarles salones, primero crea los salones (apartado 3). Entra como Propietario en `/login` («Entrar»), desde **Inicio** abre **Equipo** en el menú y llena el formulario **Nuevo usuario**:

| Campo                                       | Administrador                                 | Vendedor                          |
| ------------------------------------------- | --------------------------------------------- | --------------------------------- |
| Nombre                                      | Administrador Prueba                          | Vendedor Prueba                   |
| Correo                                      | un correo de prueba, distinto en cada usuario | un correo de prueba               |
| Contraseña temporal (mínimo 10)             | elige una contraseña de prueba                | elige una contraseña de prueba    |
| Rol                                         | Administrador                                 | Vendedor (es la opción de inicio) |
| Salones asignados (no aplica a propietario) | Salón Jardín Demo y Salón Terraza Demo        | **solo** Salón Jardín Demo        |

Pulsa **Crear usuario**; debe aparecer el aviso «Usuario creado». Si el correo ya existe, dice «Ese correo ya está registrado» (ACC-RN-07). El Vendedor con un solo salón es lo que permite los casos negativos de alcance: abrir por dirección un evento de «Salón Terraza Demo» (EVT-RN-05, ACC-RN-04). Si algún caso necesita un Administrador sin «Salón Terraza Demo», crea un segundo administrador con solo el Jardín.

Equipo no permite cambiar el rol ni los salones de un usuario ya creado (H-16): si te equivocas, crea otro usuario con otro correo.

Abre una ventana privada o un navegador distinto por cada rol para no cerrar la sesión del Propietario. Los roles de cada caso están en el campo «Rol» del caso; qué ve cada rol, en [permisos](permisos.md).

## 3. Datos mínimos

Se capturan en este orden, entrando como Propietario.

**Dos salones.** En **Salones**, formulario **Nuevo salón**, pulsa **Crear salón** (debe aparecer el aviso «Salón creado»). Cada uno cubre un modo de renta distinto, porque apartar pide cosas diferentes (CAL-RN-07):

| Campo                  | Salón Jardín Demo | Salón Terraza Demo |
| ---------------------- | ----------------- | ------------------ |
| Nombre                 | Salón Jardín Demo | Salón Terraza Demo |
| Capacidad (personas)   | 150               | 80                 |
| Cómo se renta          | Día completo      | Por horario        |
| Montaje (min antes)    | 0                 | 60                 |
| Limpieza (min después) | 0                 | 30                 |

En «Día completo» el montaje y la limpieza no cuentan (CAL-RN-09), por eso el Jardín va con `0` y `0`; el paso Salón del asistente ya no los pide.

Puedes elegir «Por turnos» al crear o editar un salón; un salón por turnos no admite apartar ni bloquear (CFG-RN-07). Si un valor queda mal, usa **Editar** en la lista de Salones en lugar de archivar y crear otro.

**Sus políticas.** En **Configuración → Políticas** (o Inicio → Políticas) el Propietario deja los valores iniciales o los cambia: apartado a 48 horas, anticipo mínimo 20 %, descuento máximo del vendedor 5 % y liquidación 14 días antes (CFG-RN-10 a CFG-RN-13). Los casos se escriben con esos valores salvo que el caso pida otro. El contrato automático sigue en **Empresa**; viene encendido.

**Un cliente.** En **Clientes**, formulario **Nuevo cliente**: Nombre «Ana Ejemplo», Teléfono `5500000000` (se guarda en 10 dígitos; también se acepta con máscara, `52`, `+52` o `01`, y un `+1` u otro largo dice «Teléfono a 10 dígitos») y el Origen es opcional. Pulsa **Crear cliente**; debe aparecer el aviso «Cliente creado.». Para los casos del aviso de teléfono repetido necesitas intentar crear otro cliente con el mismo teléfono (CLI-RN-04).

**Un paquete en el catálogo.** En **Configuración → Catálogo**, **Nuevo paquete**: nombre (por ejemplo «Paquete básico») y precio en pesos. Debe aparecer el aviso «Paquete creado». Mientras el catálogo esté vacío, la pestaña Precio dice «El catálogo aún no tiene precios.» y el Vendedor no puede cotizar con paquetes ni servicios (EVT-RN-08).

Para los casos QA-PAG-24 en adelante ten a la mano una foto JPEG o PNG de menos de 25 MB, un PDF de prueba, un archivo de texto renombrado a .jpg y un archivo de más de 25 MB.

### Dos reservas en la misma fecha y salón

Desde la pantalla ya no se captura una segunda reserva en una fecha y un salón que ya tienen algo (EVT-RN-03): cada reserva nueva necesita una fecha libre del salón, así que en los casos que piden varias reservas elige fechas distintas. Los casos que de verdad necesitan dos eventos en la misma fecha (por ejemplo, para probar que apartar uno bloquea al otro, CAL-RN-08) preparan el segundo así, solo en tu base local:

1. Captura la primera reserva desde la pantalla. Copia el identificador del evento de la dirección `/eventos/<identificador>` y el del cliente que quieras para la segunda de la dirección `/clientes/<identificador>` (puede ser el mismo cliente u otro).
2. Abre la consola de la base local (el mismo comando del apartado 4) y ejecuta, con la fecha del segundo evento escrita entre comillas (la misma del primero para dos reservas en un día; la del bloqueo si el primero es de otro día). Salón, vendedor, comisión y zona horaria se toman del primer evento:

   ```sql
   INSERT INTO events (id, customer_id, venue_id, seller_id, commission_rate_bps, event_date, time_zone, updated_at)
   SELECT gen_random_uuid()::text, '<identificador del cliente>', venue_id, seller_id, commission_rate_bps, '<fecha AAAA-MM-DD>', time_zone, now()
   FROM events WHERE id = '<identificador del primer evento>';
   ```

3. Recarga el Calendario: el día muestra los dos borradores, en el mismo salón y con la fecha que indicaste. El segundo nace en Borrador: si el caso lo pide Cotizado, cotízalo desde su ficha.

Para un bloqueo y un evento el mismo día, captura primero el borrador y bloquea después la fecha (el borrador no ocupa y el bloqueo se acepta), o bloquea primero y usa la sentencia de arriba con el identificador de cualquier evento del mismo salón e indica en ella la fecha del bloqueo para crear el segundo. Este camino edita datos a mano: no lo uses en staging ni en una instalación con datos reales; no es una función del producto.

## 4. Forzar un vencimiento

Por defecto un apartado vence 48 horas después de apartarse (CFG-RN-10). Para probar el vencimiento sin esperar dos días, baja las horas en **Políticas** (mínimo 1 hora) **antes** de apartar; un apartado ya hecho no cambia de vencimiento al guardar políticas.

Tres caminos, en orden de preferencia:

1. **Políticas.** En **Configuración → Políticas**, pon «Horas de apartado» en **1**, guarda (aviso «Políticas guardadas»), aparta una fecha nueva sin abonos y deja corriendo `pnpm worker`. En poco más de una hora el worker lo vence (CAL-RN-10). Vuelve a dejar 48 horas cuando termines si los demás casos lo asumen.
2. **Esperar.** Con 48 horas en Políticas, aparta la fecha y vuelve pasadas las 48 horas con el worker corriendo.
3. **Datos preparados, solo en tu base local.** Aparta la fecha desde la aplicación (sin abonos). Copia el identificador de la dirección `/eventos/<identificador>`, abre una consola de la base local de desarrollo (`docker compose --profile dev exec postgres psql -U citaagil -d citaagil_dev`, los valores del `docker-compose.yml` del repositorio) y ejecuta, para poner su vencimiento en un momento ya pasado:

   ```sql
   UPDATE events SET hold_expires_at = now() AT TIME ZONE 'UTC' - interval '1 minute'
   WHERE id = '<identificador del evento>' AND status = 'HOLD';
   ```

   Después hay dos maneras de verlo vencer. Con el worker corriendo, en menos de dos minutos el evento pasa a Vencido y el Historial dice «Apartado vencido» (CAL-RN-10). Sin esperar, apartar o reprogramar otro evento sobre esa misma fecha lo vence en el momento y libera el hueco.

   Solo vence un apartado **sin dinero cobrado**; con un abono vigente sigue ocupando y el detalle dice «Apartado vencido con abono: decide un administrador.» (CAL-RN-11). Este camino edita datos a mano: no lo uses en staging ni en una instalación con datos reales, y no sustituye una prueba con el reloj real. No es una función del producto y no está documentada en otro lugar.

**Para tener un evento de fecha pasada.** La aplicación ya no aparta, reprograma ni captura una reserva en un día anterior a hoy (CAL-RN-05, CAL-RN-15 y EVT-RN-03): dice «Elige hoy o un día posterior». Un evento Confirmado de fecha pasada solo existe cuando el tiempo corre: confirma un evento cuya fecha es hoy (cotiza con «Importe libre» como Propietario, aparta hoy y regístrale un abono de al menos el 20 % de lo contratado) y vuelve a él al día siguiente, con el worker corriendo; «Marcar realizado» aparece cuando la ocupación ya terminó (CAL-RN-18) y el worker también lo hace solo en la siguiente hora en punto. Los casos que piden un evento de fecha pasada llevan «requiere esperar o datos preparados».

## 5. Staging

Si el caso se ejecuta en un entorno de pruebas compartido en lugar de local, pide acceso al responsable del proyecto. Esta documentación no trae direcciones ni credenciales. Los pasos de creación de usuarios y salones son los mismos; lo que cambia es que el propietario lo crea el operador por consola del servidor, no tú.

## 6. Cómo reportar un fallo

Un reporte debe permitir a otra persona repetir el fallo sin preguntarte nada. Incluye:

| Dato                       | Qué anotar                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID del caso                | El ID del caso que ejecutabas (por ejemplo, el que aparece en el título del caso). Si no es de un caso, dilo.                                           |
| Rol                        | Propietario, Administrador o Vendedor, y los salones asignados al usuario.                                                                              |
| Dispositivo                | Móvil (390×844) o escritorio (1280 o más), con el navegador y su versión.                                                                               |
| Commit o versión           | En local: el resultado de `git log -1 --oneline` en el directorio de la aplicación. En una instalación con imagen: el campo `version` de `/api/health`. |
| Pasos                      | Numerados, desde el estado de los datos hasta el fallo, con el texto exacto de los botones.                                                             |
| Esperado frente a obtenido | Qué decía el caso que ocurriría y qué ocurrió, con el mensaje exacto de la pantalla.                                                                    |
| Captura                    | Pantalla completa, con el mensaje visible. Sin contraseñas ni datos reales.                                                                             |

**Sobre la versión.** `/api/health` devuelve un campo `version`, pero con `pnpm dev` siempre dice `dev`, porque nadie define la variable `APP_VERSION` en el arranque local; y no trae el commit (H-41). En una instalación con imagen, `version` es la etiqueta de la imagen, que puede ser un número y no un commit. Por eso, en local, anota la salida de `git log -1 --oneline` del directorio desde donde corre la aplicación y, si tienes cambios sin guardar, dilo. En una instalación, anota el campo `version` y el nombre de la imagen que te dé el responsable.

Un fallo del producto es un hallazgo para el responsable del proyecto. Un caso que dice algo distinto de lo que hace la pantalla porque el caso está mal escrito se corrige en la documentación; dilo en el reporte.
