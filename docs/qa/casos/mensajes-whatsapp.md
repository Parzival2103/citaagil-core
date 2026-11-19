# Casos de QA: mensajes de WhatsApp

> Estado: Disponible (V5); En construcción (QA-MSG-22 a QA-MSG-30, conexión de WhatsApp, 1.2.0) · Revisado: 2026-11-19 contra `308121c` · Fuente: spec §2.1, §3.7, §4.3, §7.2, §8.1, §8.3, D-06, D-21, D-24; catálogo de [mensajes de WhatsApp](../../funciones/mensajes-whatsapp.md); alcance y plan de implementación de V5; [permisos](../permisos.md)

V5 ya está en `main`, pero estos casos todavía no se contrastaron con la pantalla real: ejecútalos y corrige lo que difiera.

Los casos QA-MSG-22 a QA-MSG-30 son de la conexión de WhatsApp (1.2.0, en construcción): están escritos desde el [diseño](../../superpowers/specs/2026-11-16-whatsapp-conexion-design.md) y el código, y **no se han ejecutado**. Piden un proveedor real de prueba o un servidor local que imite sus respuestas; la prueba con un envío real y con el teléfono la hace el responsable del proyecto en staging.

Estos casos están escritos antes del código: salen de la página de [mensajes de WhatsApp](../../funciones/mensajes-whatsapp.md) y del plan de implementación de V5 (se escribieron antes de que V5 llegara a `main`). Los textos que la página de funciones fija van entre comillas; los que solo trae el plan llevan «el plan prevé». Al ejecutar cada caso, corrige lo que la pantalla real diga distinto y pasa «Automatizado» de `no` a la prueba que lo cubra, si existe (hay pruebas de V5 en `tests/db`, `tests/unit` y `tests/e2e/v5-citas.spec.ts`).

Prepara el entorno con [Preparación](../preparacion.md): un usuario por rol, «Salón Jardín Demo» y «Salón Terraza Demo», el Vendedor Prueba asignado solo al Jardín, el cliente «Ana Ejemplo» y el plan Max (incluye avisos). El Propietario escribe el teléfono `5500000040` del Vendedor Prueba en «Equipo». Estos casos usan el proveedor simulado (`WHATSAPP_PROVIDER=fake`): nada sale a WhatsApp. Para ver los avisos «Pendiente» antes de que salgan, deja el worker detenido; para verlos salir, arráncalo (`pnpm worker`). Las citas se agendan como en [Citas](citas.md). El envío real con el proveedor Lebytek lo prueba el responsable del proyecto en staging, no se reproduce aquí.

### QA-MSG-01 — Una cita nueva genera sus cuatro avisos

| Campo        | Valor                                                                                                                                                                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                      |
| Cubre        | [MSG-RN-01](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-02](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-10](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-21](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                                                                                                                                                                                                             |
| Dispositivo  | Ambos                                                                                                                                                                                                                                     |
| Automatizado | no                                                                                                                                                                                                                                        |

**Precondición:** el worker detenido. El Vendedor Prueba con teléfono `5500000040`. Las cinco plantillas con sus valores de inicio.

**Pasos:**

1. Como Administrador Prueba, agenda una cita para el Vendedor Prueba dentro de 3 horas, con Ana Ejemplo.
2. Abre «Más» → «Mensajes» y la pestaña «Pendientes».
3. Abre el detalle de la cita.

**Resultado esperado:** Paso 2: cuatro avisos al Vendedor, «Al registrar», «1 hora antes», «30 minutos antes» y «Al inicio», cada uno con el destinatario («Vendedor» y su teléfono), la cita (cliente y fecha), el estado «Pendiente» y los intentos. Ninguno es «Reprogramación». Los cinco avisos están habilitados y van solo al personal: no hay avisos a Ana Ejemplo. Paso 3: el detalle trae los mismos cuatro avisos con su estado y su motivo.

### QA-MSG-02 — Un aviso cuya hora ya pasó nace Cancelado

| Campo        | Valor                                                    |
| ------------ | -------------------------------------------------------- |
| Prioridad    | alta                                                     |
| Cubre        | [MSG-RN-03](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                            |
| Dispositivo  | Ambos                                                    |
| Automatizado | no                                                       |

**Precondición:** el worker detenido y el Vendedor Prueba con teléfono.

**Pasos:**

1. Como Administrador Prueba, agenda una cita para el Vendedor Prueba que empiece en 20 minutos.
2. Abre «Mensajes» y revisa las pestañas «Pendientes» y «Cancelados».

**Resultado esperado:** «Al registrar» y «Al inicio» están en «Pendientes». «1 hora antes» y «30 minutos antes» están en «Cancelados» con el motivo «Ya era tarde al agendar».

### QA-MSG-03 — El worker que llega tarde cancela el aviso, pero un reintento manual no

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                              |
| Cubre        | [MSG-RN-04](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-19](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                                                                                       |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | no                                                                                                                  |

**Precondición:** requiere esperar o datos preparados: el worker detenido y una cita con un aviso «Pendiente» cuya hora ya pasó hace más de 15 minutos. Agenda la cita a 2 horas y espera, o un programador mueve la hora del aviso en la base local.

**Pasos:**

1. Arranca el worker con el aviso retrasado más de 15 minutos.
2. Abre «Mensajes» y la pestaña «Cancelados».
3. Si el aviso quedó «Falló» por otro motivo, usa «Reintentar» (ver QA-MSG-17).

**Resultado esperado:** Paso 2: el aviso está «Cancelado» con el motivo «Llegó tarde al envío» y no se mandó. Los 15 minutos son un valor de la instalación sin pantalla (H-06). El reintento manual de un aviso fallido no aplica esta tolerancia: lo decide una persona.

### QA-MSG-04 — Reprogramar una cita reajusta los avisos

| Campo        | Valor                                                                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                                                           |
| Cubre        | [MSG-RN-05](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-08](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-21](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                                                                                                                                                  |
| Dispositivo  | Ambos                                                                                                                                                                          |
| Automatizado | no                                                                                                                                                                             |

**Precondición:** una cita del Vendedor Prueba dentro de 3 horas, con el worker corriendo, para que «Al registrar» ya salió y los otros tres están «Pendientes». Para ver un aviso ya aceptado de la cita: espera a que el worker procese «Al registrar».

**Pasos:**

1. Abre «Mensajes» y mira «Pendientes» y «Enviados» o «Aceptados».
2. Reprograma la cita a dentro de 5 horas.
3. Vuelve a «Mensajes» y revisa «Pendientes», «Cancelados» y «Aceptados».
4. Con el worker detenido, edita las «Notas» de la cita («Editar datos») y revisa «Pendientes».

**Resultado esperado:** Paso 2: se reprograma. Paso 3: los avisos «1 hora antes», «30 minutos antes» y «Al inicio» antiguos están «Cancelados» con «Cita reprogramada»; hay tres avisos nuevos «Pendientes» con las horas nuevas y un aviso «Reprogramación», que sale de inmediato; «Al registrar» no se repite. El aviso que ya había salido conserva su estado y trae la marca «La cita cambió después del envío». Paso 4: «Editar» no toca los avisos: no nacen ni se cancelan avisos.

### QA-MSG-05 — Cancelar la cita cancela solo los avisos pendientes

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                              |
| Cubre        | [MSG-RN-06](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-08](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                                                                                       |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | no                                                                                                                  |

**Precondición:** una cita con «Al registrar» ya enviado (worker corriendo) y tres avisos «Pendientes».

**Pasos:**

1. Cancela la cita (QA-CIT-10).
2. Abre «Mensajes» y mira «Cancelados» y los avisos ya enviados.

**Resultado esperado:** Los tres avisos pendientes están «Cancelados» con «Cita cancelada». El que ya salió conserva su estado y trae «La cita cambió después del envío».

### QA-MSG-06 — Cerrar la cita cancela los avisos pendientes

| Campo        | Valor                                                    |
| ------------ | -------------------------------------------------------- |
| Prioridad    | normal                                                   |
| Cubre        | [MSG-RN-07](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                            |
| Dispositivo  | Escritorio                                               |
| Automatizado | no                                                       |

**Precondición:** una cita que ya empezó (QA-CIT-11) con avisos «Pendientes» todavía (por ejemplo «Al inicio»), con el worker detenido, y otro aviso ya enviado.

**Pasos:**

1. Marca la cita como realizada («Marcar realizada») o «No asistió».
2. Abre «Mensajes» y revisa «Cancelados» y los avisos ya enviados.

**Resultado esperado:** Los avisos pendientes quedan «Cancelados» con «Cita cerrada»; los ya enviados conservan su estado y traen la marca «La cita cambió después del envío».

### QA-MSG-07 — Cambiar el vendedor antes del envío: el aviso va al teléfono del nuevo

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                              |
| Cubre        | [MSG-RN-09](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-10](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                                                                                       |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | no                                                                                                                  |

**Precondición:** «Vendedor Dos» con teléfono `5500000041`; una cita del Vendedor Prueba dentro de 3 horas con el worker detenido.

**Pasos:**

1. Abre «Mensajes», «Pendientes», y anota el teléfono del destinatario de los avisos.
2. Cambia el vendedor de la cita a «Vendedor Dos» (QA-CIT-12).
3. Vuelve a «Pendientes».
4. Arranca el worker y abre «Mensajes» cuando haya procesado el primer aviso.

**Resultado esperado:** Paso 3: los mismos avisos, sin avisos nuevos, con el teléfono de «Vendedor Dos». Paso 4: el aviso se envía a ese teléfono.

### QA-MSG-08 — El Propietario escribe el teléfono de un usuario y el número se normaliza

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                              |
| Cubre        | [MSG-RN-10](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-11](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                                                                                         |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | no                                                                                                                  |

**Precondición:** el Vendedor Prueba sin teléfono.

**Pasos:**

1. En «Equipo», junto al Vendedor Prueba, escribe el teléfono `5500000040` y guárdalo.
2. Agenda una cita para él (worker detenido) y abre «Mensajes», «Pendientes».
3. Vuelve a «Equipo», borra el teléfono y guarda. Escribe `55 0000 0040` y guarda.
4. Escribe `+52 55 0000 0040` y guarda.
5. Escribe `+1 555 123 4567` y guarda.

**Resultado esperado:** Paso 1: se guarda. Paso 2: el destinatario es el teléfono del vendedor; el plan prevé que el destino sea `52` más los diez dígitos (`525500000040`). Paso 3: borrar el teléfono lo deja vacío; `55 0000 0040` se acepta y queda guardado como `5500000040`. Paso 4: `+52 55 0000 0040` también se acepta y queda en los mismos 10 dígitos. Paso 5: se rechaza con «Teléfono a 10 dígitos» (un `+1` u otro largo no es un teléfono de México). Al salir del campo, el teléfono se muestra con máscara.

### QA-MSG-09 — Un vendedor sin teléfono: sus avisos fallan y no se reintentan solos

| Campo        | Valor                                                                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                                                                         |
| Cubre        | [MSG-RN-10](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-11](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-18](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                                                                                                                                                  |
| Dispositivo  | Ambos                                                                                                                                                                          |
| Automatizado | no                                                                                                                                                                             |

**Precondición:** el Vendedor Prueba sin teléfono; el worker corriendo.

**Pasos:**

1. Agenda una cita para él dentro de 3 horas (QA-CIT-13: avisa «No recibirá avisos por WhatsApp»).
2. Abre «Mensajes» y la pestaña «Fallidos».
3. Espera unos minutos y vuelve a mirar.

**Resultado esperado:** Los avisos al vendedor están «Falló» con el motivo de teléfono inválido, sin más intentos: un teléfono inválido no se reintenta solo. La cita sigue Programada.

### QA-MSG-10 — Si el vendedor y el cliente tienen el mismo teléfono, solo sale el del vendedor

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                              |
| Cubre        | [MSG-RN-12](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-02](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                                                                                         |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | no                                                                                                                  |

**Precondición:** la plantilla «1 hora antes» con destinatarios «Ambos». Un cliente «Cliente Igual» con teléfono `5500000040`, el mismo que el del Vendedor Prueba. El worker detenido.

**Pasos:**

1. Agenda una cita con «Cliente Igual» para el Vendedor Prueba dentro de 3 horas.
2. Abre «Mensajes» y revisa «Pendientes» y «Cancelados».

**Resultado esperado:** «1 hora antes» tiene un aviso al «Vendedor» «Pendiente», y el aviso al «Cliente» «Cancelado» con «Mismo teléfono que el vendedor».

### QA-MSG-11 — Las cinco plantillas y sus textos de inicio

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                              |
| Cubre        | [MSG-RN-13](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-15](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                                                                                         |
| Dispositivo  | Ambos                                                                                                               |
| Automatizado | no                                                                                                                  |

**Precondición:** el plan es Max; nadie ha editado las plantillas.

**Pasos:**

1. En «Configuración» abre «Plantillas de WhatsApp».
2. Lee las cinco plantillas.

**Resultado esperado:** Hay cinco, «Al registrar», «1 hora antes», «30 minutos antes», «Al inicio» y «Reprogramación», y no se pueden agregar ni borrar. Cada tarjeta nace cerrada, con destinatarios («Vendedor») e insignia «Habilitada». Al abrir una, se ve su texto con variables entre dobles llaves, el selector «Insertar variable» (nombres como «Nombre de cliente», no la lista completa de marcadores), «Habilitar mensaje automático» encendido y una vista previa con datos de ejemplo. Por ejemplo, «1 hora antes» dice «En 1 hora:», una línea en blanco y las líneas «📌 {{cita.tipo}} con {{cliente.nombre}}», «🕥 {{cita.hora}}» y «🗺️ {{salon.nombre}}» ([MSG-RN-15](../../funciones/mensajes-whatsapp.md#reglas)); la vista previa las muestra en líneas separadas. Los marcadores son `{{cliente.nombre}}`, `{{cliente.telefono}}`, `{{cita.fecha}}`, `{{cita.hora}}`, `{{cita.tipo}}`, `{{salon.nombre}}`, `{{vendedor.nombre}}` y `{{evento.fechaInteres}}`. Solo una tarjeta está abierta a la vez.

### QA-MSG-12 — Editar una plantilla: variables, vista previa y textos de respaldo

| Campo        | Valor                                                                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                                                                         |
| Cubre        | [MSG-RN-13](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-14](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-16](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                                                                                                                                                    |
| Dispositivo  | Ambos                                                                                                                                                                          |
| Automatizado | no                                                                                                                                                                             |

**Precondición:** una cita ya enviada con el texto original de «Al registrar» (QA-MSG-16).

**Pasos:**

1. En «Plantillas de WhatsApp» abre «Al registrar».
2. En «Insertar variable» elige «Nombre del vendedor» y toca «Insertar». Completa el texto: `Hola, {{vendedor.nombre}}: {{cita.tipo}} el {{cita.fecha}} a las {{cita.hora}} en {{salon.nombre}}, interés: {{evento.fechaInteres}}`.
3. Lee la vista previa y guarda.
4. Agenda una cita sin salón y sin fecha de interés y mira el cuerpo del aviso nuevo en «Mensajes».
5. Abre el aviso enviado antes de editar.

**Resultado esperado:** Paso 2: «Insertar» deja `{{vendedor.nombre}}` en el texto; el selector sigue mostrando el nombre, no el marcador. Paso 3: la vista previa sustituye las variables por datos de ejemplo; el plan prevé «Guardar» y que el botón diga «Guardando…» mientras se envía. Paso 4: el aviso nuevo dice «sin salón» y «sin fecha» donde faltan esos datos; «cita.tipo» sale como «Visita» o «Llamada», la fecha con el día de la semana y sin año (`jueves 19 de noviembre`) y la hora en 12 horas con am/pm en minúscula (`11:15 am`); el teléfono del cliente con la máscara `(811) 664-2117` si son 10 dígitos. Paso 5: el aviso viejo conserva el texto exacto con que se envió: editar la plantilla no cambia lo ya enviado.

### QA-MSG-13 — Una variable desconocida se rechaza al guardar

| Campo        | Valor                                                    |
| ------------ | -------------------------------------------------------- |
| Prioridad    | normal                                                   |
| Cubre        | [MSG-RN-13](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                              |
| Dispositivo  | Escritorio                                               |
| Automatizado | no                                                       |

**Precondición:** el plan es Max.

**Pasos:**

1. En «Plantillas de WhatsApp» abre «Al inicio».
2. Escribe `Hola {{cliente.apodo}}` en el texto y guarda.

**Resultado esperado:** No se guarda; el plan prevé un mensaje de error de variable desconocida que nombra `cliente.apodo`. La plantilla conserva su texto anterior.

### QA-MSG-14 — Una plantilla deshabilitada cancela sus avisos

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                              |
| Cubre        | [MSG-RN-16](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-05](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                                                                                         |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | no                                                                                                                  |

**Precondición:** el worker detenido.

**Pasos:**

1. Abre «1 hora antes», apaga «Habilitar mensaje automático» y guarda.
2. Agenda una cita dentro de 3 horas y abre «Mensajes» y la pestaña «Cancelados».
3. Vuelve a encender «Habilitar mensaje automático» y guarda.

**Resultado esperado:** Paso 2: no hay aviso «1 hora antes» «Pendiente»; el aviso, si nace, está «Cancelado» con «Plantilla deshabilitada» y no «Falló». Los otros avisos nacen normales. Paso 3: las citas nuevas vuelven a generar ese aviso.

### QA-MSG-15 — Una plantilla dirigida a «Ambos» genera un aviso por destinatario

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                              |
| Cubre        | [MSG-RN-02](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-21](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                                                                                         |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | no                                                                                                                  |

**Precondición:** «Ana Ejemplo» con teléfono `5500000000`; el Vendedor Prueba con teléfono `5500000040`. El worker detenido.

**Pasos:**

1. En «Al registrar» elige «Destinatarios» «Ambos» y guarda.
2. Agenda una cita con Ana Ejemplo y abre «Mensajes», «Pendientes».

**Resultado esperado:** «Al registrar» aparece dos veces: una al «Vendedor» con su teléfono y otra al «Cliente» con `5500000000`. Las demás plantillas siguen con un solo destinatario.

### QA-MSG-16 — El aviso pasa de «Pendiente» a «Aceptado por el proveedor» y a «Enviado»

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                |
| Cubre        | [MSG-RN-17](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-21](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                                                                                       |
| Dispositivo  | Ambos                                                                                                               |
| Automatizado | no                                                                                                                  |

**Precondición:** el worker corriendo y el proveedor simulado.

**Pasos:**

1. Agenda una cita dentro de 3 horas para el Vendedor Prueba.
2. Abre «Mensajes» y la pestaña «Pendientes» enseguida.
3. Recarga cada pocos segundos y mira «Aceptados».
4. Espera un par de minutos y mira «Enviados».

**Resultado esperado:** «Al registrar» sale de «Pendientes», pasa a «Aceptados» como «Aceptado por el proveedor» y, un minuto después, cuando el worker consulta el estado, a «Enviados» como «Enviado». Los otros tres siguen «Pendientes» hasta su hora.

### QA-MSG-17 — Reintentar un aviso que falló

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                              |
| Cubre        | [MSG-RN-18](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-19](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                                                                                       |
| Dispositivo  | Ambos                                                                                                               |
| Automatizado | no                                                                                                                  |

**Precondición:** requiere datos preparados: un aviso «Falló» por un error del proveedor y otro «El proveedor no lo entregó». El proveedor simulado no falla solo; un programador los deja así en la base local, o se usa el de pruebas que lo hace fallar.

**Pasos:**

1. Abre «Mensajes» y la pestaña «Fallidos».
2. En un aviso «Falló», toca «Reintentar».
3. Lee la confirmación y toca «Sí, reintentar» (el plan prevé ese botón y un botón para no hacerlo).
4. Intenta reintentar un aviso que ya salió o que ya no admite reintento.

**Resultado esperado:** Paso 1: la pestaña incluye los avisos «Falló» y «El proveedor no lo entregó», con el último error visible y los intentos. Paso 2: aparece un resumen del aviso: se pide confirmación. Paso 3: mientras se envía, el botón dice «Reintentando…»; el aviso vuelve a «Pendientes» y sale; la acción queda en la auditoría. Paso 4: el plan prevé «Este aviso no se puede reintentar.».

### QA-MSG-18 — Un aviso incierto: «Confirmar enviado» o «Reenviar como nuevo»

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                              |
| Cubre        | [MSG-RN-20](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-18](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                                                                                       |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | no                                                                                                                  |

**Precondición:** requiere datos preparados: dos avisos «Incierto», es decir, sin respuesta del proveedor tras agotar los intentos. Un programador los deja así en la base local.

**Pasos:**

1. Abre «Mensajes» y la pestaña «Inciertos».
2. En el primer aviso toca «Confirmar enviado», escribe una nota y confirma.
3. En el segundo toca «Reenviar como nuevo» y confirma.

**Resultado esperado:** Un aviso incierto nunca se reenvía solo. Paso 2: la nota es obligatoria; el aviso pasa a «Enviado» y queda en la auditoría. Paso 3: el aviso vuelve a «Pendientes» con una clave nueva y la acción queda en la auditoría. Ambas piden confirmación con un resumen.

### QA-MSG-19 — La pantalla Mensajes: seis pestañas, y quién la ve

| Campo        | Valor                                                           |
| ------------ | --------------------------------------------------------------- |
| Prioridad    | alta                                                            |
| Cubre        | [MSG-RN-21](../../funciones/mensajes-whatsapp.md#reglas) · CA-1 |
| Rol          | Administrador de solo el Jardín; Vendedor; Propietario          |
| Dispositivo  | Ambos                                                           |
| Automatizado | no                                                              |

**Precondición:** avisos de citas del Jardín y de la Terraza en varios estados.

**Pasos:**

1. Como Administrador del Jardín, abre «Más» y busca «Mensajes». Recorre las pestañas.
2. Como Vendedor Prueba, abre «Más» y busca «Mensajes».
3. Como Vendedor Prueba, escribe `/mensajes` en la barra de direcciones.
4. Como Propietario, abre «Mensajes».

**Resultado esperado:** Paso 1: seis pestañas, «Pendientes», «Aceptados», «Enviados», «Fallidos», «Inciertos» y «Cancelados»; cada fila trae el aviso, el destinatario, la cita, el estado en texto, el motivo o el error, los intentos y la marca «La cita cambió después del envío». Solo los avisos de citas de sus salones; no los de la Terraza. Paso 2: «Más» no trae «Mensajes». Paso 3: no se abre la pantalla: una página no encontrada o «No tienes permiso para ver esto». Paso 4: ve los de todos los salones. Una pestaña sin avisos dice, según el plan, «Sin avisos en esta pestaña.».

### QA-MSG-20 — En Plus no nacen avisos y uno que despierta queda cancelado

| Campo        | Valor                                                                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                         |
| Cubre        | [MSG-RN-22](../../funciones/mensajes-whatsapp.md#reglas) · [CIT-RN-22](../../funciones/citas.md#reglas) · [CFG-RN-20](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                                                                                                                                    |
| Dispositivo  | Escritorio                                                                                                                                                     |
| Automatizado | parcial: `tests/db/plan-gates.test.ts`                                                                                                                         |

**Precondición:** en Max, una cita con avisos «Pendientes» (worker detenido). Quien opera reinició con `PLAN=plus`, `MAX_VENUES=3` y `MAX_USERS=8`.

**Pasos:**

1. Mira «Más» y «Configuración». Escribe `/mensajes` en la barra de direcciones.
2. Agenda otra cita y revisa sus avisos en el detalle.
3. Arranca el worker y espera a que despierte el aviso de la primera cita.
4. Quien opera vuelve a Max (`PLAN=max`, `MAX_VENUES=5`, `MAX_USERS=20`), reinicia y abre «Mensajes».

**Resultado esperado:** Paso 1: «Mensajes» y «Plantillas de WhatsApp» no están; `/mensajes` no abre la pantalla. Paso 2: la cita se agenda (Plus incluye citas) y no nacen avisos. Paso 3: el aviso que ya estaba pendiente queda «Cancelado» y no se envía. Paso 4: «Mensajes» lo muestra en «Cancelados» con «Tu plan no incluye avisos de WhatsApp».

### QA-MSG-21 — El Administrador y el Vendedor no editan plantillas ni teléfonos

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                |
| Cubre        | [MSG-RN-13](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-10](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador; Vendedor                                                                                             |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | no                                                                                                                  |

**Precondición:** sesiones del Administrador Prueba y del Vendedor Prueba.

**Pasos:**

1. Como Administrador Prueba, busca «Configuración» en el menú. Escribe `/configuracion/plantillas-whatsapp` (la ruta que prevé el plan) y `/configuracion/equipo`.
2. Repite como Vendedor Prueba.

**Resultado esperado:** Ninguno ve «Plantillas de WhatsApp» ni «Equipo» en el menú. Por dirección, «No tienes permiso para ver esto» (o una página no encontrada si la ruta no existe). Solo el Propietario edita las plantillas y el teléfono de cada usuario.

### QA-MSG-22 — Configuración → WhatsApp: Conectado, con el proveedor

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                |
| Cubre        | [MSG-RN-24](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-25](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                                                                                         |
| Dispositivo  | Ambos                                                                                                               |
| Automatizado | parcial: `tests/unit/whatsapp-connection-view.test.ts`                                                              |

**Precondición:** plan Max. Una instalación de prueba con un número ya vinculado, una con Lebytek y otra con Green API (o un servidor local que imite al proveedor y conteste «autorizado»). Es la prueba que el operador hace en staging; no se reproduce con el proveedor simulado.

**Pasos:**

1. Entra como Propietario Prueba y abre Más → Configuración.
2. Toca «WhatsApp» («Número que manda los avisos»).
3. Repite con la instalación del otro proveedor.

**Resultado esperado:** Paso 2: un icono grande de palomita sobre un círculo verde suave, el título «WhatsApp conectado», la etiqueta «Conectado» y el texto «Los avisos salen desde este número.»; debajo, «Qué sale desde aquí» con dos puntos (los avisos de citas al personal y que cada uno se puede editar o apagar) y los botones «Editar plantillas» (lleva a «Plantillas de WhatsApp») y «Ver mensajes enviados» (lleva a «Mensajes»), de al menos 44 px. En móvil van en una columna, uno bajo otro; en escritorio la tarjeta no pasa de un ancho cómodo y los botones van lado a lado. No hay código QR ni botón «Actualizar código». No aparece número de teléfono ni nombre de perfil. La pantalla no muestra el nombre del proveedor, el token, la URL ni el identificador de la instancia. Paso 3: lo mismo con el otro proveedor.

### QA-MSG-23 — Configuración → WhatsApp: Sin vincular, con el código QR y actualización sola

| Campo        | Valor                                                    |
| ------------ | -------------------------------------------------------- |
| Prioridad    | alta                                                     |
| Cubre        | [MSG-RN-24](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                              |
| Dispositivo  | Ambos                                                    |
| Automatizado | no                                                       |

**Precondición:** plan Max. Una instancia real (Lebytek o Green API) sin teléfono vinculado, y un teléfono con WhatsApp para escanear.

**Pasos:**

1. Como Propietario Prueba abre Configuración → WhatsApp.
2. Lee la pantalla. En tu teléfono abre WhatsApp, entra a «Dispositivos vinculados», toca «Vincular un dispositivo» y escanea el código.
3. Sin tocar nada en la pantalla, espera hasta 30 segundos.
4. Antes de escanear (en otra prueba), toca «Actualizar código».

**Resultado esperado:** Paso 1: la etiqueta «Sin vincular», «Escanea este código con tu teléfono», los tres pasos («Abre WhatsApp en tu teléfono.», «Entra a Dispositivos vinculados.», «Toca Vincular un dispositivo y apunta la cámara a este código.»), el código QR grande y legible sobre fondo claro (también en esquema oscuro), el botón «Actualizar código» y «Esta página se actualiza sola cada 15 segundos.». Paso 2: el teléfono vincula el número. Paso 3: dentro de unos 15 a 30 segundos la pantalla cambia sola a «Conectado» y deja de actualizarse. Paso 4: el código se vuelve a pedir al proveedor y la pantalla muestra uno vigente.

**Negativos:**

- Con la pantalla abierta más de unos 10 minutos sin conectar: «Dejamos de actualizar solos. Toca el botón para revisar otra vez.»; «Actualizar código» la reanuda.

### QA-MSG-24 — Configuración → WhatsApp: el código todavía no está listo y la instancia está iniciando

| Campo        | Valor                                                    |
| ------------ | -------------------------------------------------------- |
| Prioridad    | normal                                                   |
| Cubre        | [MSG-RN-24](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                              |
| Dispositivo  | Escritorio                                               |
| Automatizado | no                                                       |

**Precondición:** plan Max. Un servidor local que imite al proveedor (o una instancia recién creada) que responda «iniciando» y, en otra prueba, «esperando vincular» sin entregar el código.

**Pasos:**

1. Como Propietario Prueba abre Configuración → WhatsApp con la instancia iniciando.
2. Repite con la instancia que espera vincular sin código.

**Resultado esperado:** Paso 1: la etiqueta «Iniciando», «Preparando tu número…» y un botón «Actualizar»; la página se actualiza sola cada 15 segundos. Paso 2: la etiqueta «Sin vincular», los tres pasos y un aviso «El código todavía no está listo. Toca «Actualizar código» en unos segundos.» en lugar de la imagen.

### QA-MSG-25 — Configuración → WhatsApp: Con problema

| Campo        | Valor                                                    |
| ------------ | -------------------------------------------------------- |
| Prioridad    | normal                                                   |
| Cubre        | [MSG-RN-24](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                              |
| Dispositivo  | Ambos                                                    |
| Automatizado | no                                                       |

**Precondición:** plan Max. Un servidor local que imite al proveedor (o una instancia real) para provocar cada motivo. El texto del motivo depende del proveedor: con Green API, token inválido, número bloqueado o restringido, instancia dormida, sin respuesta; con Lebytek, además, instancia borrada.

**Pasos:**

1. Como Propietario Prueba abre Configuración → WhatsApp con cada motivo.

**Resultado esperado:** la etiqueta «Con problema» con su ícono, el motivo en palabras llanas, según el proveedor (con Green API, por ejemplo, «Token inválido», «Sin respuesta del proveedor», «El número está bloqueado por WhatsApp» o «WhatsApp restringió el número temporalmente»; «La instancia fue borrada en el proveedor» solo sale con Lebytek) y «Avísale al equipo de Cita Ágil.». No hay QR. La pantalla no revela el token ni la URL. El texto largo no se sale de la tarjeta en móvil.

### QA-MSG-26 — Configuración → WhatsApp: Sin configurar y Simulado

| Campo        | Valor                                                    |
| ------------ | -------------------------------------------------------- |
| Prioridad    | normal                                                   |
| Cubre        | [MSG-RN-24](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                              |
| Dispositivo  | Ambos                                                    |
| Automatizado | parcial: `tests/unit/whatsapp-connection-view.test.ts`   |

**Precondición:** plan Max. Para «Simulado», el entorno local de [Preparación](../preparacion.md) (`WHATSAPP_PROVIDER=fake` en `dev`). Para «Sin configurar», una instalación en modo `production` con `WHATSAPP_PROVIDER=fake` (no se hace en una instalación con datos reales).

**Pasos:**

1. En el entorno local, entra como Propietario Prueba y abre Configuración → WhatsApp.
2. En la instalación en `production` sin proveedor real, abre la misma pantalla.

**Resultado esperado:** Paso 1: la etiqueta «Simulado» y «Modo de prueba: los avisos no salen por WhatsApp.». Paso 2: la etiqueta «Sin configurar» y «Tu número de WhatsApp todavía no está dado de alta. Pídeselo al equipo de Cita Ágil.». En ambos, sin QR ni botones.

### QA-MSG-27 — Configuración → WhatsApp: quién la ve y en qué plan

| Campo        | Valor                                                                   |
| ------------ | ----------------------------------------------------------------------- |
| Prioridad    | alta                                                                    |
| Cubre        | [MSG-RN-24](../../funciones/mensajes-whatsapp.md#reglas)                |
| Rol          | Propietario; Administrador; Vendedor                                    |
| Dispositivo  | Escritorio                                                              |
| Automatizado | parcial: `tests/unit/authz.test.ts` y `tests/unit/config-items.test.ts` |

**Precondición:** sesiones del Propietario Prueba, del Administrador Prueba y del Vendedor Prueba. Una instalación en Max y otra en Plus (o Starter).

**Pasos:**

1. En Max, como Propietario Prueba abre Más → Configuración.
2. Como Administrador Prueba y como Vendedor Prueba, busca «WhatsApp» en el menú de Configuración y escribe `/configuracion/whatsapp` en la barra de direcciones.
3. En Plus, como Propietario Prueba, busca «WhatsApp» en Configuración y escribe `/configuracion/whatsapp`.

**Resultado esperado:** Paso 1: «WhatsApp» («Número que manda los avisos») aparece junto a «Plantillas WhatsApp». Paso 2: ninguno de los dos ve la entrada y la ruta responde «No tienes permiso para ver esto». Paso 3: la entrada no existe y la ruta responde página no encontrada.

### QA-MSG-28 — Un aviso incierto con Green API no se reintenta: solo se concilia

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                |
| Cubre        | [MSG-RN-26](../../funciones/mensajes-whatsapp.md#reglas) · [MSG-RN-20](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                                                                                       |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | parcial: `tests/db/reminders-send.test.ts` y `tests/unit/message-action-state.test.ts`                              |

**Precondición:** plan Max con `WHATSAPP_PROVIDER` en `greenapi` y un servidor local que imite a Green API y no conteste a tiempo al envío (el simulado de Preparación no sirve: es idempotente). Una cita con un aviso por salir. El worker en marcha.

**Pasos:**

1. Deja que el aviso salga y espera a que el envío agote el tiempo.
2. Como Administrador Prueba, abre Más → Mensajes → «Inciertos» y abre el aviso.
3. Busca el botón «Reintentar».
4. Toca «Confirmar enviado» en un aviso y «Reenviar como nuevo» en otro.

**Resultado esperado:** Paso 1: el aviso queda «Incierto» de inmediato, con un solo intento, sin reintento automático. Paso 3: no hay «Reintentar» ni se ofrece el reintento con la misma clave. Paso 4: «Confirmar enviado» pide nota obligatoria y deja el aviso «Enviado»; «Reenviar como nuevo» lo vuelve «Pendiente» y se envía otra vez. Ambas acciones quedan auditadas. Con Lebytek, en cambio, el mismo aviso se reintenta solo con la misma clave y «Reintentar» sigue disponible dentro de 24 horas (QA-MSG-18).

### QA-MSG-29 — Configuración → WhatsApp en móvil y escritorio: carga, error y contenido largo

| Campo        | Valor                                                    |
| ------------ | -------------------------------------------------------- |
| Prioridad    | normal                                                   |
| Cubre        | [MSG-RN-24](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                              |
| Dispositivo  | Ambos                                                    |
| Automatizado | no                                                       |

**Precondición:** plan Max. Los estados de QA-MSG-22 a QA-MSG-26 a la mano.

**Pasos:**

1. En móvil (390×844) y en escritorio (1280 o más), abre Configuración → WhatsApp en cada estado, con esquema claro y oscuro.
2. Con el servidor local que imita al proveedor, hazlo responder lento y luego con un error.
3. Con un motivo de error muy largo, mira la tarjeta.

**Resultado esperado:** cada estado se ve completo sin desplazarse hacia los lados; los botones miden al menos 44 px; la etiqueta de estado se entiende sin depender del color; el QR conserva fondo claro y mide como máximo 280 px; mientras carga se ve un esqueleto de la página y no un cuadro en blanco; un error del proveedor se muestra como «Con problema» y no como una pantalla rota; el texto largo se parte dentro de la tarjeta.

### QA-MSG-30 — Con Green API, un envío interrumpido no se repite solo

| Campo        | Valor                                                    |
| ------------ | -------------------------------------------------------- |
| Prioridad    | alta                                                     |
| Cubre        | [MSG-RN-26](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Administrador                                            |
| Dispositivo  | Escritorio                                               |
| Automatizado | parcial: `tests/db/reminders-send.test.ts`               |

**Precondición:** plan Max con `WHATSAPP_PROVIDER` en `greenapi` y un servidor local que imite a Green API y tarde en contestar al envío (más que el tiempo que tardas en detener el worker, pero menos que el tope de envío). Una cita con un aviso por salir. El worker en marcha.

**Pasos:**

1. Deja que el aviso salga y, mientras el servidor local todavía no contesta, detén el worker a la fuerza (por ejemplo `docker compose kill worker`, o Ctrl+C dos veces en `pnpm worker`).
2. Arranca el worker otra vez y espera a que pg-boss reintente el trabajo.
3. Como Administrador Prueba, abre Más → Mensajes → «Inciertos».
4. Repite con Lebytek (o el simulado) en lugar de Green API.

**Resultado esperado:** Paso 2: el servidor local no recibe un segundo envío. Paso 3: el aviso está «Incierto» con el motivo «El proveedor no permite reintentar sin duplicar; concilia en Mensajes» y solo ofrece «Confirmar enviado» y «Reenviar como nuevo» (QA-MSG-28). Paso 4: con un proveedor idempotente el trabajo reenvía con la misma clave y el aviso termina aceptado.
