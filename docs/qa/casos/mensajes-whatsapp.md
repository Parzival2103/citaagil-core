# Casos de QA: mensajes de WhatsApp

> Estado: Disponible (V5) · Revisado: 2026-10-22 contra `41f7f78` · Fuente: spec §2.1, §3.7, §4.3, §7.2, §8.1, §8.3, D-06, D-21, D-24; catálogo de [mensajes de WhatsApp](../../funciones/mensajes-whatsapp.md); alcance y plan de implementación de V5; [permisos](../permisos.md)

V5 ya está en `main`, pero estos casos todavía no se contrastaron con la pantalla real: ejecútalos y corrige lo que difiera.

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

**Resultado esperado:** Hay cinco, «Al registrar», «1 hora antes», «30 minutos antes», «Al inicio» y «Reprogramación», y no se pueden agregar ni borrar. Cada tarjeta nace cerrada, con destinatarios («Vendedor») e insignia «Habilitada». Al abrir una, se ve su texto con variables entre dobles llaves, el selector «Insertar variable» (nombres como «Nombre de cliente», no la lista completa de marcadores), «Habilitar mensaje automático» encendido y una vista previa con datos de ejemplo. Por ejemplo, «1 hora antes» dice «En 1 hora: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.». Los marcadores son `{{cliente.nombre}}`, `{{cliente.telefono}}`, `{{cita.fecha}}`, `{{cita.hora}}`, `{{cita.tipo}}`, `{{salon.nombre}}`, `{{vendedor.nombre}}` y `{{evento.fechaInteres}}`. Solo una tarjeta está abierta a la vez.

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

**Resultado esperado:** Paso 2: «Insertar» deja `{{vendedor.nombre}}` en el texto; el selector sigue mostrando el nombre, no el marcador. Paso 3: la vista previa sustituye las variables por datos de ejemplo; el plan prevé «Guardar» y que el botón diga «Guardando…» mientras se envía. Paso 4: el aviso nuevo dice «sin salón» y «sin fecha» donde faltan esos datos; «cita.tipo» sale como «Visita» o «Llamada», la fecha como fecha larga con el día de la semana y la hora como `HH:mm`. Paso 5: el aviso viejo conserva el texto exacto con que se envió: editar la plantilla no cambia lo ya enviado.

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
