# Preparación del entorno de prueba

> Estado: Disponible (V0–V4) · Revisado: 2026-10-23 contra `d02af66` · Fuente: spec §4.4, §10; `README.md`, `src/cli/`, pantallas de Configuración

Esta página deja listo el entorno para ejecutar los casos de QA: un usuario por rol, dos salones y un cliente. No hay script de datos de prueba (la semilla `seed-demo` es de V9), así que todo se captura a mano desde la aplicación. Los casos usan los nombres de aquí («Salón Jardín Demo», «Ana Ejemplo»); si cambias un nombre, cámbialo también al leer el caso.

Prueba siempre en dos tamaños: móvil (390×844) y escritorio (1280 o más). Si algo de esta página no se puede hacer desde la interfaz, lo dice y marca los casos afectados como «requiere esperar o datos preparados».

## 1. Requisitos y arranque local

1. Instala los requisitos y arranca la aplicación con los pasos de [Arranque del README](../../README.md#arranque). No se copian aquí.
2. Deja corriendo **`pnpm worker`** en otro proceso, mientras pruebas. Sin él, un apartado sin abono no vence solo, un evento confirmado no pasa a Realizado y los PDF de recibos, contratos y estados de cuenta se quedan en «Generando…» (CAL-RN-23, DCM-RN-12). `/api/health` también lo señala: sin worker dice `degraded`.
3. Antes de la primera reserva, revisa la zona horaria en Empresa. Queda fija desde que se aparta o se bloquea por primera vez (CFG-RN-04).

## 2. Un usuario por rol

Necesitas tres usuarios, uno por rol, con la contraseña de prueba que tú elijas (al menos 10 caracteres; no reutilices una contraseña real). Anota correos y contraseñas fuera del repositorio.

**Propietario.** Se crea por consola, porque no hay registro desde la pantalla (ACC-RN-08, ACC-RN-09). Es el primer paso, antes de abrir la aplicación. Con la base migrada:

```bash
OPERATOR=tu-nombre pnpm cli create-owner --email <correo de prueba> --name "Propietario Prueba" --password '<elige una contraseña de prueba>'
```

Detalle del comando y de sus mensajes en [comandos del CLI](../tecnica/trabajos.md#comandos-del-cli). Si ya existe un propietario, el comando lo dice y no crea otro.

**Administrador y Vendedor.** Los crea el Propietario desde la aplicación. Para poder asignarles salones, primero crea los salones (apartado 3). Entra como Propietario en `/login` («Entrar»), desde **Inicio** abre **Equipo** en el menú y llena el formulario **Nuevo usuario**:

| Campo                                       | Administrador                                 | Vendedor                          |
| ------------------------------------------- | --------------------------------------------- | --------------------------------- |
| Nombre                                      | Administrador Prueba                          | Vendedor Prueba                   |
| Correo                                      | un correo de prueba, distinto en cada usuario | un correo de prueba               |
| Contraseña temporal (mínimo 10)             | elige una contraseña de prueba                | elige una contraseña de prueba    |
| Rol                                         | Administrador                                 | Vendedor (es la opción de inicio) |
| Salones asignados (no aplica a propietario) | Salón Jardín Demo y Salón Terraza Demo        | **solo** Salón Jardín Demo        |

Pulsa **Crear usuario**; debe decir «Usuario creado». Si el correo ya existe, dice «Ese correo ya está registrado» (ACC-RN-07). El Vendedor con un solo salón es lo que permite los casos negativos de alcance: abrir por dirección un evento de «Salón Terraza Demo» (EVT-RN-05, ACC-RN-04). Si algún caso necesita un Administrador sin «Salón Terraza Demo», crea un segundo administrador con solo el Jardín.

Equipo no permite cambiar el rol ni los salones de un usuario ya creado (H-16): si te equivocas, crea otro usuario con otro correo.

Abre una ventana privada o un navegador distinto por cada rol para no cerrar la sesión del Propietario. Los roles de cada caso están en el campo «Rol» del caso; qué ve cada rol, en [permisos](permisos.md).

## 3. Datos mínimos

Se capturan en este orden, entrando como Propietario.

**Dos salones.** En **Salones**, formulario **Nuevo salón**, pulsa **Crear salón** (debe decir «Salón creado»). Cada uno cubre un modo de renta distinto, porque apartar pide cosas diferentes (CAL-RN-07):

| Campo                  | Salón Jardín Demo | Salón Terraza Demo |
| ---------------------- | ----------------- | ------------------ |
| Nombre                 | Salón Jardín Demo | Salón Terraza Demo |
| Capacidad (personas)   | 150               | 80                 |
| Cómo se renta          | Día completo      | Por horario        |
| Montaje (min antes)    | 0                 | 60                 |
| Limpieza (min después) | 0                 | 30                 |

La opción «Turnos» no se puede elegir y un salón por turnos no admite apartar (CFG-RN-07, H-15). Un salón ya creado no se edita, solo se archiva: si un valor queda mal, archívalo y crea otro con otro nombre.

**Sus políticas.** No hay pantalla para las políticas (H-06). Quedan con sus valores iniciales fijos: el apartado vence a las 48 horas, el anticipo mínimo es 30 % de lo contratado, el Vendedor no puede dar descuentos y la liquidación se espera 7 días antes (CFG-RN-10 a CFG-RN-13). Los casos se escriben con esos valores. El único interruptor que se cambia desde la pantalla es «Emitir el contrato automáticamente al confirmar», en Empresa; viene encendido.

**Un cliente.** En **Clientes**, formulario **Nuevo cliente**: Nombre «Ana Ejemplo», Teléfono `5500000000` (10 dígitos seguidos, sin espacios ni guiones; con espacios la pantalla dice «Teléfono a 10 dígitos», H-21) y el Origen es opcional. Pulsa **Crear cliente**; debe decir «Cliente creado.». Para los casos del aviso de teléfono repetido necesitas intentar crear otro cliente con el mismo teléfono (CLI-RN-04).

**Un paquete en el catálogo.** Aquí la interfaz no alcanza: **no hay pantalla ni comando para crear un paquete o un servicio** (H-12). Mientras el catálogo esté vacío, la pestaña Precio dice «El catálogo aún no tiene precios.», el Vendedor no puede cotizar nada y el Propietario y el Administrador solo cotizan con «Importe libre» (EVT-RN-08). Por eso los casos que cotizan con un paquete o como Vendedor quedan como **requiere datos preparados**. Para prepararlos, un programador carga el paquete en la base local, por ejemplo llamando a `catalogService.createPackage` desde un script o insertando una fila en la tabla `packages` (nombre y precio en centavos; la tabla también pide `id` y `updated_at`, que Prisma genera y la base no). No hay semilla ni comando documentado para esto.

Para los casos QA-PAG-24 en adelante ten a la mano una foto JPEG o PNG de menos de 25 MB, un PDF de prueba, un archivo de texto renombrado a .jpg y un archivo de más de 25 MB.

## 4. Forzar un vencimiento

Un apartado vence 48 horas después de apartarse y esas horas no se pueden cambiar desde la aplicación: no hay pantalla de políticas (H-06 y CFG-RN-10), ni comando en la CLI, ni semilla. Poner las horas «al mínimo» tampoco ayudaría: el mínimo que acepta el sistema es 1 hora. Los casos que dependen de un apartado vencido (CAL-RN-10, CAL-RN-11, CAL-RN-12 con un vencido, CAL-RN-19, PAG-RN-04) quedan como **requiere esperar o datos preparados** (H-40).

Dos caminos, en orden de preferencia:

1. **Esperar.** Aparta la fecha, deja corriendo `pnpm worker` y vuelve pasadas las 48 horas. El worker lo vence en un par de minutos (CAL-RN-10).
2. **Datos preparados, solo en tu base local.** Aparta la fecha desde la aplicación (sin abonos). Copia el identificador de la dirección `/eventos/<identificador>`, abre una consola de la base local de desarrollo (`docker compose --profile dev exec postgres psql -U citaagil -d citaagil_dev`, los valores del `docker-compose.yml` del repositorio) y ejecuta, para poner su vencimiento en un momento ya pasado:

   ```sql
   UPDATE events SET hold_expires_at = now() AT TIME ZONE 'UTC' - interval '1 minute'
   WHERE id = '<identificador del evento>' AND status = 'HOLD';
   ```

   Después hay dos maneras de verlo vencer. Con el worker corriendo, en menos de dos minutos el evento pasa a Vencido y el Historial dice «Apartado vencido» (CAL-RN-10). Sin esperar, apartar o reprogramar otro evento sobre esa misma fecha lo vence en el momento y libera el hueco.

   Solo vence un apartado **sin dinero cobrado**; con un abono vigente sigue ocupando y el detalle dice «Apartado vencido con abono: decide un administrador.» (CAL-RN-11). Este camino edita datos a mano: no lo uses en staging ni en una instalación con datos reales, y no sustituye una prueba con el reloj real. No es una función del producto y no está documentada en otro lugar.

**Para completar un evento sin esperar al día de la fecha.** Ninguna pantalla impide apartar una fecha pasada (límite en [Calendario y disponibilidad](../funciones/calendario-y-disponibilidad.md#límites-actuales)). Cotiza con «Importe libre» como Propietario, aparta una fecha pasada, regístrale un abono de al menos el 30 % de lo contratado para que quede Confirmado, y «Marcar realizado» aparece en seguida porque la ocupación ya terminó (CAL-RN-18). El worker también lo hace solo en la siguiente hora en punto.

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
