# Mensajes de WhatsApp

> Estado: Disponible (V5); En construcción (conexión del número por QR y Green API, y avisos del sistema al grupo de WhatsApp: salen en la 1.2.0) · Revisado: 2026-11-19 contra `308121c`; MSG-RN-27 a MSG-RN-34 (avisos del sistema al grupo): 2026-11-19 contra `0d8dd85` (rama `feat/avisos-sistema`) · Fuente: spec §2.1 (fila Notificaciones WhatsApp), §3.7, §4.3, §7.2, §8.1, §8.3, D-06, D-21, D-24, D-29, CA-1, CA-7, CA-19; alcance de V5; [diseño de la conexión de WhatsApp](../superpowers/specs/2026-11-16-whatsapp-conexion-design.md); [diseño de los avisos del sistema](../superpowers/specs/2026-11-19-avisos-del-sistema-design.md)

## Qué resuelve

Cuando se agenda una cita, el sistema avisa por WhatsApp al vendedor (y, si el Propietario lo decide, también al cliente): al registrar la cita, una hora antes, media hora antes y a la hora de la cita; y avisa de nuevo si se reprograma. Los avisos salen solos desde el worker, se reajustan si la cita cambia y se pueden revisar, reintentar o conciliar en la pantalla Mensajes. El texto de cada aviso es una plantilla que edita el Propietario.

Cada instalación manda los avisos desde su propio número de WhatsApp. El operador da de alta el proveedor, la instancia y el token en su consola, y el Propietario vincula su teléfono escaneando un código QR en Configuración → WhatsApp, donde también ve si el número está conectado (MSG-RN-24 a MSG-RN-26).

Aparte de los avisos de citas, hay un segundo tipo: los **avisos del sistema**. Cuando alguien registra un evento, un abono o un gasto, o cambia los detalles de un evento, llega un aviso corto a **un grupo de WhatsApp** de la instalación, para que el dueño se entere sin entrar a la aplicación. No tocan los avisos de citas, no se editan y no se apagan. El grupo lo configura el operador y lo enviado se lee en «Avisos del grupo», dentro de Mensajes (MSG-RN-27 a MSG-RN-34). Es una función En construcción: sale en la 1.2.0.

V5 está en `main`. Las reglas de abajo se escribieron desde el alcance y el plan; al usarlas en QA, contrastar con el código y anotar hallazgos si difieren.

## Quién puede hacerlo

| Acción                                                                      | Propietario | Administrador      | Vendedor |
| --------------------------------------------------------------------------- | ----------- | ------------------ | -------- |
| Ver Mensajes (si el plan incluye avisos: Max)                               | Sí          | Sí, en sus salones | No       |
| Ver los avisos de una cita en su detalle                                    | Sí          | Sí, en sus salones | No       |
| Reintentar un aviso fallido o incierto                                      | Sí          | Sí, en sus salones | No       |
| Conciliar un aviso incierto («Confirmar enviado» o «Reenviar como nuevo»)   | Sí          | Sí, en sus salones | No       |
| Editar las plantillas de WhatsApp (si el plan es Max)                       | Sí          | No                 | No       |
| Editar el teléfono de un usuario en Equipo                                  | Sí          | No                 | No       |
| Ver el estado del número y escanear el QR en Configuración → WhatsApp (Max) | Sí          | No                 | No       |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

Las acciones usan `message.manage` (Administrador y superiores), `template.manage`, `whatsapp.connect` y `user.manage` (solo Propietario). El worker actúa con permisos de sistema `system.sendMessage` y `system.pollMessage`: puede enviar y consultar mensajes, nada más (CA-23).

## Estados y cambios de estado

Un aviso nace Pendiente y termina en uno de los estados finales. Los nombres que siguen son los que el plan de implementación prevé mostrar en pantalla; pueden cambiar. En cada aviso, «Aceptado» aparece como «Aceptado por el proveedor».

```mermaid
stateDiagram-v2
    [*] --> Pendiente : Se agenda o reprograma la cita
    Pendiente --> Enviando : El worker lo toma
    Pendiente --> Cancelado : Cita reprogramada, cancelada o cerrada, ya era tarde, plantilla deshabilitada o mismo teléfono
    Pendiente --> Fallo : Teléfono inválido
    Enviando --> Aceptado : El proveedor lo acepta
    Enviando --> Fallo : Error definitivo o intentos agotados
    Enviando --> Incierto : Sin respuesta tras agotar intentos
    Aceptado --> Enviado : El proveedor confirma la entrega
    Aceptado --> NoEntregado : El proveedor informa que falló
    Fallo --> Pendiente : Reintentar
    NoEntregado --> Pendiente : Reintentar
    Incierto --> Pendiente : Reintentar o reenviar como nuevo
    Incierto --> Enviado : Confirmar enviado
```

| Desde               | Hacia                  | Quién      | Qué lo dispara                                                                                           |
| ------------------- | ---------------------- | ---------- | -------------------------------------------------------------------------------------------------------- |
| (alta)              | Pendiente              | El sistema | Agendar o reprogramar una cita (MSG-RN-01, MSG-RN-05).                                                   |
| (alta)              | Cancelado              | El sistema | El aviso nace con la hora ya pasada (MSG-RN-03).                                                         |
| Pendiente           | Cancelado              | El sistema | Reprogramar, cancelar o cerrar la cita; el plan no incluye avisos; plantilla deshabilitada; llegó tarde. |
| Pendiente           | Enviando               | El worker  | Llega la hora del aviso.                                                                                 |
| Enviando            | Aceptado               | El worker  | El proveedor acepta el mensaje.                                                                          |
| Aceptado            | Enviado / No entregado | El worker  | Consulta del estado al proveedor (MSG-RN-17).                                                            |
| Pendiente           | Falló                  | El worker  | Teléfono inválido, antes de intentar el envío (MSG-RN-11).                                               |
| Enviando            | Falló                  | El worker  | Rechazo definitivo del proveedor o intentos agotados (MSG-RN-18).                                        |
| Enviando            | Incierto               | El worker  | Sin respuesta concluyente tras agotar intentos o 24 horas (MSG-RN-18).                                   |
| Falló, No entregado | Pendiente              | P, A       | «Reintentar» (MSG-RN-19).                                                                                |
| Incierto            | Enviado / Pendiente    | P, A       | «Confirmar enviado» o «Reenviar como nuevo» (MSG-RN-20).                                                 |

## Reglas

- **MSG-RN-01** Cada cita genera cuatro avisos: «Al registrar» (al momento de agendar), «1 hora antes», «30 minutos antes» y «Al inicio» (a la hora de la cita). Reprogramar genera además el aviso de «Reprogramación», que sale de inmediato. Las horas de salida se calculan en instantes, sin depender de la zona horaria; la zona solo sirve para mostrarlas. Fuente: spec §8.1, D-06, D-21, CA-7; alcance de V5 (reglas de dominio).
- **MSG-RN-02** Por defecto los cinco avisos están habilitados y van solo al personal (el vendedor de la cita). Cada plantilla puede dirigirse al Vendedor, al Cliente o a Ambos; con Ambos nace un aviso por cada destinatario. Fuente: spec D-06, §8.1; alcance de V5.
- **MSG-RN-03** Un aviso cuya hora ya pasó no se envía: nace Cancelado. Con una cita que empieza en 20 minutos, «1 hora antes» y «30 minutos antes» nacen Cancelados («Ya era tarde al agendar») y «Al registrar» y «Al inicio» siguen activos. Fuente: spec CA-7; alcance de V5 (reglas de dominio).
- **MSG-RN-04** Si el worker toma un aviso con más de 15 minutos de retraso sobre su hora, lo cancela («Llegó tarde al envío») y no lo manda. Los 15 minutos son la tolerancia por defecto de la instalación y no tienen pantalla (H-06). El reintento manual no aplica esta tolerancia. ⚠ difiere del spec: el spec no exime al reintento manual (H-31). Fuente: spec §8.1; alcance de V5 (decisión 8).
- **MSG-RN-05** Reprogramar una cita cancela los avisos Pendientes de la versión anterior («Cita reprogramada») y crea los nuevos «1 hora antes», «30 minutos antes» y «Al inicio» con las horas nuevas, más el aviso de «Reprogramación» si su plantilla está habilitada. «Al registrar» no se repite. Fuente: spec §8.1, D-21, CA-7, CA-19.
- **MSG-RN-06** Cancelar la cita deja Cancelados («Cita cancelada») solo los avisos Pendientes. Fuente: spec CA-7.
- **MSG-RN-07** Cerrar la cita como Realizada o No asistió cancela sus avisos Pendientes («Cita cerrada») y marca los demás con la nota de que la cita cambió. ⚠ difiere del spec: el motivo «cita cerrada» no está entre los del spec (H-31). Fuente: alcance de V5 (decisión 6); ver CIT-RN-13.
- **MSG-RN-08** Lo que ya salió no se retira. Un aviso Enviando, Aceptado o Enviado cuya cita se reprogramó o canceló conserva su estado y muestra la marca «La cita cambió después del envío». Un aviso que se estaba enviando cuando la cita cambió termina Aceptado con esa marca. Fuente: spec §8.1, §3.7, CA-19.
- **MSG-RN-09** Si se cambia el vendedor de la cita antes de que salga un aviso al personal, el aviso se envía al teléfono del vendedor nuevo, sin crear otro aviso: el teléfono se resuelve en el momento de enviar. Fuente: spec §8.1, CA-19; alcance de V5 (casos de uso).
- **MSG-RN-10** El teléfono del personal sale de su ficha de usuario y el del cliente, de su ficha de cliente. Un usuario sin teléfono no recibe avisos: sus avisos fallan por teléfono inválido y al agendar se advierte «No recibirá avisos por WhatsApp». El Propietario podrá escribir el teléfono de cada usuario en Equipo. Fuente: alcance de V5 (decisión 12, pantalla Nueva cita); ver ACC-RN-15 y CIT-RN-18; H-32.
- **MSG-RN-11** El número de destino se normaliza a `52` seguido de 10 dígitos: se quitan espacios, guiones, paréntesis y el signo `+`; un número de 10 dígitos recibe el `52` al inicio (por ejemplo, `5500000000` sale como `525500000000`); uno de 12 o 13 dígitos que ya empieza con `52` se deja igual; cualquier otro valor es inválido, el aviso queda Falló y no se reintenta solo. Fuente: alcance de V5 (decisión 4); spec §8.1.
- **MSG-RN-12** Si el vendedor y el cliente tienen el mismo teléfono para un mismo aviso, solo se envía el del vendedor y el del cliente queda Cancelado («Mismo teléfono que el vendedor»). Fuente: spec §8.1.
- **MSG-RN-13** Hay cinco plantillas fijas: «Al registrar», «1 hora antes», «30 minutos antes», «Al inicio» y «Reprogramación». Solo el Propietario las edita, en Configuración → Plantillas de WhatsApp, y solo si el plan es Max. La lista nace cerrada; se abre una plantilla a la vez. Puede cambiar el texto, los destinatarios y si la plantilla está habilitada, y ve una vista previa con datos de ejemplo. Las variables se eligen en «Insertar variable» por su nombre (por ejemplo «Nombre de cliente») y el texto guarda el marcador. Los marcadores son `{{cliente.nombre}}`, `{{cliente.telefono}}`, `{{cita.fecha}}`, `{{cita.hora}}`, `{{cita.tipo}}`, `{{salon.nombre}}`, `{{vendedor.nombre}}` y `{{evento.fechaInteres}}`; una variable desconocida se rechaza al guardar. Fuente: spec §8.1, §4.3, D-06, D-21; alcance de V5 (decisión 13).
- **MSG-RN-14** Las variables siempre producen texto: sin salón dicen «sin salón»; sin fecha de interés, «sin fecha»; el tipo dice «Visita» o «Llamada». El teléfono del cliente sale con la máscara de México, `(811) 664-2117`, si son 10 dígitos; si no lo son, sale como está guardado. La fecha de la cita sale sin año y con el día de la semana, `jueves 19 de noviembre`; la fecha de interés conserva el año. La hora de la cita va en 12 horas con «am» o «pm» en minúscula: `11:15 am`, `5:30 pm`, `12:00 pm`, `12:05 am` (la medianoche es `12:xx am`). Fuente: alcance de V5 (decisión 13); ajuste de formato del 2026-11-19.
- **MSG-RN-15** Los textos de partida de las plantillas llevan un encabezado, una línea en blanco y una línea por dato con su icono, y van dirigidos al Vendedor y habilitados. Con datos de ejemplo, «Al registrar» sale así:

  ```text
  Nueva cita:

  📌 Visita con Edson malo
  📞 Tel: (811) 664-2117
  🗓️ jueves 19 de noviembre
  🕥 11:15 am
  🗺️ Quinta la playita
  👤 Atiende: Brandon Martínez
  ```

  | Plantilla        | Encabezado                | Líneas (en este orden)                                                              |
  | ---------------- | ------------------------- | ----------------------------------------------------------------------------------- |
  | Al registrar     | Nueva cita:               | 📌 tipo con cliente · 📞 Tel · 🗓️ fecha · 🕥 hora · 🗺️ salón · 👤 Atiende: vendedor |
  | 1 hora antes     | En 1 hora:                | 📌 tipo con cliente · 🕥 hora · 🗺️ salón                                            |
  | 30 minutos antes | En 30 minutos:            | 📌 tipo con cliente · 🕥 hora · 🗺️ salón                                            |
  | Al inicio        | Es la hora:               | 📌 tipo con cliente · 📞 Tel · 🗺️ salón                                             |
  | Reprogramación   | Cita reprogramada, ahora: | 📌 tipo con cliente · 🗓️ fecha · 🕥 hora · 🗺️ salón                                 |

  Las instalaciones que ya existían traen el texto de una sola línea de V5; una migración (`avisos_formato`) lo cambia al formato nuevo solo en las plantillas cuyo texto sigue siendo exactamente el de fábrica. Una plantilla que el Propietario ya editó no se toca. El texto exacto de cada una está en `MESSAGE_TEMPLATE_DEFAULTS`. Fuente: alcance de V5 (modelo de datos, siembra de las cinco plantillas); ajuste de formato del 2026-11-19.

- **MSG-RN-16** Editar una plantilla actualiza la plantilla en su sitio, sin versiones, y queda en la auditoría con el valor anterior y el nuevo. Cada aviso guarda el texto exacto que se envió, así que editar una plantilla no cambia lo ya enviado. Con la plantilla deshabilitada al momento de enviar, el aviso queda Cancelado («Plantilla deshabilitada») y no Falló. ⚠ difiere del spec: la tabla de §8.1 pone este caso a la vez en Falló y en Cancelado; el alcance elige Cancelado (H-31). Fuente: alcance de V5 (decisiones 5 y 9); spec §8.1.
- **MSG-RN-17** Al enviarse, un aviso pasa a Aceptado cuando el proveedor lo recibe. Un minuto después el worker consulta su estado, hasta cinco veces: si el proveedor lo entregó pasa a Enviado; si informa que falló, a «El proveedor no lo entregó»; si no se resuelve, queda Aceptado. Una conciliación diaria revisa los Aceptados de más de 24 horas. Fuente: spec §8.1, §8.3, CA-7; alcance de V5 (worker).
- **MSG-RN-18** Los errores se reintentan solos hasta cinco intentos en total: un rechazo definitivo del proveedor no se reintenta y queda Falló; la limitación de ritmo y los errores transitorios se reintentan con espera creciente; la falta de respuesta se reintenta con la misma clave de envío mientras no pasen 24 horas, para no duplicar el mensaje, salvo con un proveedor sin clave de idempotencia como Green API, donde no se reintenta (MSG-RN-26). Al agotar los intentos, el aviso queda Falló, o Incierto si lo último fue falta de respuesta, y el trabajo pasa a una cola de inspección. El último error queda visible en Mensajes. Fuente: spec §8.1, CA-7, CA-19.
- **MSG-RN-19** El Propietario y el Administrador pueden «Reintentar» un aviso Falló o «El proveedor no lo entregó». El reintento usa una clave de envío nueva y cuenta los intentos desde cero; si el plan de implementación se mantiene, un aviso que ya no admite reintento dice «Este aviso no se puede reintentar.». Un aviso Incierto dentro de sus primeras 24 horas se reintenta con la misma clave, pero solo si el proveedor admite clave de idempotencia (con Green API no se ofrece: MSG-RN-26). Cada acción pide confirmación con resumen y queda auditada. Fuente: spec §8.1, §7.2; alcance de V5 (`retryMessage`).
- **MSG-RN-20** Un aviso Incierto nunca se reenvía solo. El Propietario y el Administrador lo concilian con «Confirmar enviado» (pide una nota obligatoria y pasa a Enviado) o «Reenviar como nuevo» (clave nueva, vuelve a Pendiente). Ambas quedan auditadas. Fuente: spec §8.1, §3.7, CA-19.
- **MSG-RN-21** La pantalla Mensajes tiene seis pestañas: Pendientes, Aceptados, Enviados, Fallidos (incluye «El proveedor no lo entregó»), Inciertos y Cancelados. Cada fila indica el aviso («Al registrar», «1 hora antes», «30 minutos antes», «Al inicio» o «Reprogramación»), el destinatario (Vendedor o Cliente y su teléfono), la cita (cliente y fecha), el estado en texto, el motivo o el error, los intentos y la marca de que la cita cambió. Solo la ven el Propietario y el Administrador, con el alcance de la cita. Fuente: spec §7.2, CA-1; alcance de V5 (pantallas).
- **MSG-RN-22** Los avisos de WhatsApp son de Max. En Plus la pantalla Citas sigue y no nacen mensajes: Mensajes y Plantillas de WhatsApp no se muestran y sus acciones se rechazan con «Tu plan no incluye avisos de WhatsApp». Los trabajos `reminders.*` siguen programados y no hacen nada si el plan no es Max. Un aviso que despierta sin esa área queda Cancelado con motivo `PLAN` y, al verlo en Max, la etiqueta «Tu plan no incluye avisos de WhatsApp». Lo ya guardado sigue. Nadie enciende los avisos en Apariencia. Fuente: spec §8.1.1, D-24.
- **MSG-RN-23** El envío usa un proveedor simulado en desarrollo y en pruebas, y el de Lebytek en una instalación real, según la variable de entorno de la instalación. La puerta de V5 prueba solo el simulado y un servidor local que imita a Lebytek; el envío real lo prueba el usuario en staging. Cita Ágil no crea las instancias de Lebytek. Desde la 1.2.0 hay un segundo proveedor real, Green API (MSG-RN-25). Fuente: spec §8.1; alcance de V5 (decisiones 10 y 11).
- **MSG-RN-24** En construcción (1.2.0). Configuración → WhatsApp (`/configuracion/whatsapp`) es del Propietario y solo existe si el plan incluye avisos (Max). Dice si el número que manda los avisos está conectado y qué proveedor lo da («Lebytek» o «Green API»). Hay siete estados: **Conectado**, con un icono grande de palomita sobre fondo verde suave, el título «WhatsApp conectado», la etiqueta «Conectado», «Los avisos salen desde este número.», una sección «Qué sale desde aquí» (los avisos de citas al personal —al registrar, 1 hora antes, 30 minutos antes, al inicio y al reprogramar— y que cada uno se puede editar o apagar) y dos botones, «Editar plantillas» y «Ver mensajes enviados»; no muestra número ni nombre del perfil porque el proveedor no los entrega aquí; **Sin vincular**, con el código QR, los pasos («Abre WhatsApp en tu teléfono», «Entra a Dispositivos vinculados», «Toca Vincular un dispositivo y apunta la cámara a este código») y el botón «Actualizar código», o, si el proveedor todavía no entrega el código, el aviso «El código todavía no está listo»; **Iniciando** («Preparando tu número…»); **Con problema**, con el motivo en palabras llanas y «Avísale al equipo de Cita Ágil»; **Sin configurar** («Tu número de WhatsApp todavía no está dado de alta. Pídeselo al equipo de Cita Ágil.», sin QR) cuando la instalación no tiene proveedor real o le faltan datos; y **Simulado** («Modo de prueba: los avisos no salen por WhatsApp») en desarrollo y ensayo. Mientras espera el QR o inicia, la página se actualiza sola cada 15 segundos y se detiene al conectar o tras unos 10 minutos (el botón la reanuda). La pantalla solo muestra el estado: no crea, borra ni desvincula instancias ni cambia de número; eso lo hace el operador en el panel del proveedor. Administrador y Vendedor no ven la entrada y la ruta les responde como prohibida; en Starter y Plus no existe. Fuente: spec §8.1, D-24; [diseño de la conexión](../superpowers/specs/2026-11-16-whatsapp-conexion-design.md) §3 y §4.
- **MSG-RN-25** En construcción (1.2.0). El operador da de alta el número desde su consola, no la aplicación: elige el proveedor (Simulado, Lebytek o Green API) y escribe la instancia y el token. El token no se muestra en la aplicación, ni en la consola, ni en sus bitácoras; el código QR es sensible porque vincula el número, así que solo lo ve el Propietario con sesión, no se guarda y la página no queda en caché. Cada instalación usa un solo proveedor. Con Lebytek el número de destino sale como `52` más 10 dígitos. Con Green API, antes de cada primer envío a un número se pregunta al proveedor si existe en WhatsApp como `52` más 10 dígitos o como `521` más 10 dígitos, y se manda al que exista; si ninguno existe, el aviso queda Falló («El número no tiene WhatsApp») y no se reintenta solo. Fuente: spec §8.1, D-29; diseño de la conexión §5 y §6.
- **MSG-RN-26** En construcción (1.2.0). Con un proveedor que no admite clave de idempotencia (Green API), un envío sin respuesta concluyente no se reintenta solo ni con «Reintentar»: el aviso queda Incierto, porque repetirlo podría mandar el mismo mensaje dos veces. Lo mismo pasa con un intento cuyo resultado no quedó guardado (por ejemplo, el servicio de envíos se detuvo a media llamada) o con un aviso que quedó Incierto con otro proveedor antes de cambiar a Green API. Un error transitorio (red o falla del proveedor) sí se reintenta; si el proveedor ya lo había aceptado, puede llegar dos veces. El Propietario y el Administrador lo resuelven revisando en el teléfono si salió: «Confirmar enviado» (con nota) o «Reenviar como nuevo». Con Lebytek sigue como en MSG-RN-18 y MSG-RN-19. Fuente: spec §8.1; diseño de la conexión §2.
- **MSG-RN-27** En construcción (1.2.0). Los **avisos del sistema** son avisos de WhatsApp a un grupo, aparte de los avisos de citas (MSG-RN-01 a MSG-RN-26): no usan plantillas, destinatarios ni pantalla de plantillas, y no cambian los avisos de citas. Hay cuatro, con texto fijo: **Evento registrado**, **Abono registrado**, **Gasto registrado** y **Cambio de detalles**. El Propietario no edita ni apaga ninguno: si el grupo está configurado y el plan es Max, salen los cuatro. El grupo lo da de alta el operador desde su consola; en la aplicación no hay dónde escribirlo, y el Propietario lo pide al equipo de Cita Ágil. Solo funciona con Green API (con Lebytek no hay grupos). Cada aviso guarda los datos de cuando ocurrió la acción, así que el texto no cambia si el evento se edita después. Fuente: [diseño de los avisos del sistema](../superpowers/specs/2026-11-19-avisos-del-sistema-design.md) §2 (D-6, D-8), §4.1, §7, §8.
- **MSG-RN-28** En construcción (1.2.0). **Cuándo sale cada aviso.** _Evento registrado:_ al crear el borrador de un evento, desde la captura rápida del Calendario o desde «Nueva reserva» en la ficha del cliente; un borrador que no se crea porque el cliente ya existe y no se confirma no avisa. _Abono registrado:_ cada abono ya contabilizado: el abono en efectivo, al registrarse; el abono por transferencia o depósito, que queda pendiente de revisión, **al aceptarse** (mientras está pendiente o si se rechaza no avisa). Si ese abono deja el evento Confirmado, el mismo aviso lo dice con «✅ El evento quedó confirmado»; no hay un aviso aparte de «confirmado». _Gasto registrado:_ cada gasto, con o sin evento. _Cambio de detalles:_ ver MSG-RN-29. Repetir la misma acción (por ejemplo, un doble toque que reenvía el mismo abono) no repite el aviso. Fuente: diseño de los avisos del sistema §2 (D-2, D-3, D-4), §5.
- **MSG-RN-29** En construcción (1.2.0). **Cambio de detalles.** Avisa cuando, en una misma acción, cambia de verdad alguno de estos datos, y lista solo lo que cambió, con el antes y el después: la fecha del evento, el horario, el salón (al reprogramar), los asistentes y el total contratado (al agregar o quitar una línea del paquete o de extras). Al agregar o quitar una línea, el aviso dice cuál («Se agregó: …», «Se quitó: …») y, si el total cambió, el nuevo total; agregar la primera línea de un borrador lo muestra como «$0.00 → $X». Cancelar el evento avisa «🚫 Evento cancelado». **No avisan:** cambiar las notas, el tipo de evento o el vendedor, guardar sin cambiar nada, anular un abono, anular un gasto ni apartar o confirmar el evento sin abono. Fuente: diseño de los avisos del sistema §2 (D-5), §5.
- **MSG-RN-30** En construcción (1.2.0). **Qué dice cada aviso.** Cada aviso lleva un encabezado, una línea en blanco y una línea con icono por dato, con el mismo estilo de los avisos de citas (fechas sin año, teléfono con máscara de México, dinero con formato de pesos). Todos terminan con quién lo hizo: «✍️ Registró: <nombre>» o, en un cambio, «✍️ Cambió: <nombre>». Ese nombre es el de la persona que usó la aplicación. Una parte que no existe se omite, nunca se imprime un valor inventado: un evento sin tipo muestra solo el estado, uno sin teléfono omite el teléfono, un gasto sin evento omite la línea del evento. Ejemplo de «Abono registrado»:

  ```text
  💰 Nuevo abono registrado

  👤 María López · sábado 12 de diciembre
  💵 Abono: $5,000.00 (Transferencia)
  📊 Pagado $5,000.00 de $20,000.00 · Pendiente $15,000.00
  ✅ El evento quedó confirmado
  ✍️ Registró: Laura
  ```

  Los otros tres empiezan con «🆕 Nuevo evento registrado» (tipo y estado, cliente con teléfono, fecha, salón), «🧾 Nuevo gasto registrado» (concepto, importe, evento si lo hay) y «✏️ Cambio en el evento» (cliente y los cambios). El texto exacto de cada uno está en `src/modules/system-notifications/domain/render.ts`. Fuente: diseño de los avisos del sistema §6.

- **MSG-RN-31** En construcción (1.2.0). **Cuándo no se crea ningún aviso.** (a) Si la instalación no tiene grupo configurado. (b) Si el plan no incluye avisos de WhatsApp (solo Max): en Starter y Plus no nace nada. (c) Si quien hace la acción no es una persona: las importaciones del sistema anterior, las siembras y el worker no avisan, aunque registren cientos de eventos, abonos o gastos. Si el aviso ya nació y después se quita el grupo o el plan baja de Max, no sale: queda «Falló» con «Sin grupo configurado» o «Cancelado» con «Tu plan no incluye avisos de WhatsApp». Con `APP_MODE=rehearsal` o en desarrollo el proveedor es el simulado y nada sale a WhatsApp. Fuente: diseño de los avisos del sistema §4.2, §11.
- **MSG-RN-32** En construcción (1.2.0). **Quién ve los importes.** Un aviso de abono, de gasto o de total lo ve **cualquier miembro del grupo**, aunque su rol no vea Cobros en la aplicación (por ejemplo, un Vendedor). La aplicación no controla quién está en el grupo: lo decide el Propietario al armarlo, y conviene que lo sepa antes de pedirlo. Fuente: diseño de los avisos del sistema §10; manual: [Propietario](../manual/propietario.md#los-avisos-del-sistema-al-grupo-de-whatsapp).
- **MSG-RN-33** En construcción (1.2.0). **Si un aviso del sistema falla.** La acción de la persona (el abono, el gasto, el cambio) ya quedó guardada y no se deshace; el envío ocurre aparte, en el worker. Un fallo no afecta los avisos de citas. Si el proveedor rechaza el envío (el grupo se borró o el número salió del grupo), el aviso queda «Falló» con la causa. Los errores transitorios y el límite del proveedor se reintentan solos hasta cinco intentos con espera creciente; sin respuesta del proveedor, con Green API (que no admite clave de idempotencia) el aviso queda «Incierto» y no se reintenta solo, para no mandarlo dos veces (MSG-RN-26). Si el grupo cambia mientras hay avisos pendientes, salen al grupo nuevo. No hay reintento manual en esta versión. Fuente: diseño de los avisos del sistema §4.1, §11.
- **MSG-RN-34** En construcción (1.2.0). **La pantalla «Avisos del grupo».** Dentro de Mensajes hay un botón «Avisos del grupo» (`/mensajes/avisos-del-grupo`) que lista, de solo lectura, los últimos 50 avisos del sistema, el más reciente primero. Cada uno muestra su tipo, la fecha y hora en la zona horaria de la empresa, el estado en texto (Pendiente, Enviando, Aceptado por el proveedor, Enviado, Falló, El proveedor no lo entregó o Incierto) y el texto tal como salió; si aún no sale, el texto que saldrá; si falló, la causa. No hay reintento ni ningún botón de acción. La ven los mismos roles que Mensajes (Propietario y Administrador) y solo con plan Max; para los demás no existe (página no encontrada). Si la instalación no tiene grupo configurado, la pantalla lo dice («El operador aún no configuró el grupo de avisos.») y, si quedan avisos de antes, los sigue mostrando, para que se vea que fallaron con «Sin grupo configurado». Con grupo y sin avisos dice «Todavía no hay avisos del grupo». Fuente: diseño de los avisos del sistema §9, §10, §11.

## Límites actuales

- **Disponible (V5)**: Mensajes, plantillas y envío están en `main`. Contrastar con el código al cerrar hallazgos de V5.
- **Sin panel del proveedor simulado**: el spec prevé un panel de inspección en desarrollo; V5 lo omite (H-33).
- **Sin versiones de plantilla**: se editan en su sitio (H-33).
- **En construcción (1.2.0)**: Configuración → WhatsApp y Green API están implementados y no desplegados; falta la revisión renderizada de la pantalla y repetir en staging la prueba de envío real. La primera prueba mostró que Green API no reconoce `52` más 10 dígitos pero sí `521` más 10 dígitos, y el adaptador ya comprueba el prefijo antes de enviar.
- **En construcción (1.2.0), avisos del sistema al grupo**: los cuatro avisos, sus disparadores, el modo «solo grupo» de la consola y la pantalla «Avisos del grupo» están implementados y probados con el proveedor simulado; falta confirmar en staging, con Green API y un grupo real, que llegan y que su estado pasa a Enviado.
- **Sin avisos del sistema por anular un abono o un gasto, por cambiar notas, tipo o vendedor, ni por teléfonos individuales o correo**: fuera de esta versión.
- **Sin desvincular ni cambiar de número desde la aplicación**: lo hace el operador en el panel del proveedor.
- **Sin recordatorios de cobro, avisos de evento al cliente ni envío de PDF por la API**: entregas posteriores (spec §2.2).
- **Alertas por webhook y el pendiente «mensajes inciertos» en Inicio** para P y A: V7 y V9.
- **Tolerancia de avisos tardíos**: valor por defecto sin pantalla (H-06).

## Dónde se ve

- Mensajes: `/mensajes`, dentro del menú «Más».
- Detalle de una cita (`/citas/[id]`): los avisos de la cita con estado, motivo y marca de cambio.
- Configuración → WhatsApp (`/configuracion/whatsapp`), solo en Max y solo el Propietario: estado del número y QR.
- Avisos del sistema: llegan al grupo de WhatsApp de la instalación. Lo enviado se lee en «Avisos del grupo» (`/mensajes/avisos-del-grupo`), con el botón del mismo nombre en Mensajes, solo en Max y para quien ve Mensajes.
- Configuración → Plantillas de WhatsApp (`/configuracion/plantillas-whatsapp`), solo en Max, y Equipo (`/configuracion/equipo`), para el teléfono del usuario.

## Referencias

- Spec del producto §2.1, §3.7, §4.3, §7.2, §8.1, §8.3; decisiones D-06, D-21, D-24 (en [docs/decisions.md](../decisions.md)); criterios CA-1, CA-7, CA-19, CA-23. Conexión de WhatsApp: [diseño](../superpowers/specs/2026-11-16-whatsapp-conexion-design.md) y [plan](../superpowers/plans/2026-11-16-whatsapp-conexion-implementation.md); manual: [Propietario](../manual/propietario.md#vincular-el-teléfono-de-whatsapp); operación: [consola](../tecnica/operacion.md#whatsapp-de-una-instalación).
- Alcance de la entrega: [V5 citas y WhatsApp](../superpowers/plans/2026-10-20-v5-citas-whatsapp-scope.md) (decisiones 2 a 15 y reglas de dominio). Plan: [V5 implementación](../superpowers/plans/2026-10-20-v5-citas-whatsapp-implementation.md).
- Páginas relacionadas: [Citas](citas.md), [Configuración](configuracion.md), [Acceso y equipo](acceso-y-equipo.md).
- Avisos del sistema: [diseño](../superpowers/specs/2026-11-19-avisos-del-sistema-design.md) y [plan](../superpowers/plans/2026-11-19-avisos-del-sistema-implementation.md); técnica: [datos](../tecnica/datos.md#avisos-del-sistema-en-construcción), [trabajos](../tecnica/trabajos.md#avisos-del-sistema-al-grupo) y [operación](../tecnica/operacion.md).
- Pruebas: `tests/db/{reminders-send,reminders-stale,message-templates,system-notify,system-notify-triggers,system-notifications-send,quick-capture}.test.ts`, `tests/unit/system-notifications-render.test.ts`, `tests/unit/{notifications-domain,message-action-state,greenapi-provider,whatsapp-connection-view,cli-whatsapp}.test.ts` y `tests/e2e/v5-citas.spec.ts`. QA contrasta las reglas con la pantalla real.
