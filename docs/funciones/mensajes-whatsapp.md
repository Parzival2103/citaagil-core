# Mensajes de WhatsApp

> Estado: En construcción (V5) · Revisado: 2026-10-21 contra `4a47d56` · Fuente: spec §2.1 (fila Notificaciones WhatsApp), §3.7, §4.3, §7.2, §8.1, §8.3, D-06, D-21, D-24, CA-1, CA-7, CA-19; alcance de V5

## Qué resuelve

Esta función aún no está disponible. Lo que sigue describe lo aprobado y puede cambiar.

Cuando se agenda una cita, el sistema avisa por WhatsApp al vendedor (y, si el Propietario lo decide, también al cliente): al registrar la cita, una hora antes, media hora antes y a la hora de la cita; y avisa de nuevo si se reprograma. Los avisos salen solos desde el worker, se reajustan si la cita cambia y se pueden revisar, reintentar o conciliar en la pantalla Mensajes. El texto de cada aviso es una plantilla que edita el Propietario.

En este árbol no hay código de avisos ni de plantillas: V5 está en ejecución y no está en `main`.

## Quién puede hacerlo

| Acción                                                                    | Propietario | Administrador      | Vendedor |
| ------------------------------------------------------------------------- | ----------- | ------------------ | -------- |
| Ver Mensajes (con el módulo Notificaciones encendido)                     | Sí          | Sí, en sus salones | No       |
| Ver los avisos de una cita en su detalle                                  | Sí          | Sí, en sus salones | No       |
| Reintentar un aviso fallido o incierto                                    | Sí          | Sí, en sus salones | No       |
| Conciliar un aviso incierto («Confirmar enviado» o «Reenviar como nuevo») | Sí          | Sí, en sus salones | No       |
| Editar las plantillas de WhatsApp (con el módulo encendido)               | Sí          | No                 | No       |
| Editar el teléfono de un usuario en Equipo                                | Sí          | No                 | No       |
| Encender o apagar el módulo Notificaciones                                | Sí          | No                 | No       |

Detalle por estado: matriz de permisos de QA (`docs/qa/permisos.md`, se publica con la entrega de QA) · spec §4.3.

Las acciones usan `message.manage` (Administrador y superiores), `template.manage` y `user.manage` (solo Propietario). El worker actúa con permisos de sistema `system.sendMessage` y `system.pollMessage`: puede enviar y consultar mensajes, nada más (CA-23).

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

| Desde               | Hacia                  | Quién      | Qué lo dispara                                                                                |
| ------------------- | ---------------------- | ---------- | --------------------------------------------------------------------------------------------- |
| (alta)              | Pendiente              | El sistema | Agendar o reprogramar una cita (MSG-RN-01, MSG-RN-05).                                        |
| (alta)              | Cancelado              | El sistema | El aviso nace con la hora ya pasada (MSG-RN-03).                                              |
| Pendiente           | Cancelado              | El sistema | Reprogramar, cancelar o cerrar la cita; módulo apagado; plantilla deshabilitada; llegó tarde. |
| Pendiente           | Enviando               | El worker  | Llega la hora del aviso.                                                                      |
| Enviando            | Aceptado               | El worker  | El proveedor acepta el mensaje.                                                               |
| Aceptado            | Enviado / No entregado | El worker  | Consulta del estado al proveedor (MSG-RN-17).                                                 |
| Pendiente           | Falló                  | El worker  | Teléfono inválido, antes de intentar el envío (MSG-RN-11).                                    |
| Enviando            | Falló                  | El worker  | Rechazo definitivo del proveedor o intentos agotados (MSG-RN-18).                             |
| Enviando            | Incierto               | El worker  | Sin respuesta concluyente tras agotar intentos o 24 horas (MSG-RN-18).                        |
| Falló, No entregado | Pendiente              | P, A       | «Reintentar» (MSG-RN-19).                                                                     |
| Incierto            | Enviado / Pendiente    | P, A       | «Confirmar enviado» o «Reenviar como nuevo» (MSG-RN-20).                                      |

## Reglas

- **MSG-RN-01** En construcción (V5). Cada cita genera cuatro avisos: «Al registrar» (al momento de agendar), «1 hora antes», «30 minutos antes» y «Al inicio» (a la hora de la cita). Reprogramar genera además el aviso de «Reprogramación», que sale de inmediato. Las horas de salida se calculan en instantes, sin depender de la zona horaria; la zona solo sirve para mostrarlas. Fuente: spec §8.1, D-06, D-21, CA-7; alcance de V5 (reglas de dominio).
- **MSG-RN-02** En construcción (V5). Por defecto los cinco avisos están habilitados y van solo al personal (el vendedor de la cita). Cada plantilla puede dirigirse al Vendedor, al Cliente o a Ambos; con Ambos nace un aviso por cada destinatario. Fuente: spec D-06, §8.1; alcance de V5.
- **MSG-RN-03** En construcción (V5). Un aviso cuya hora ya pasó no se envía: nace Cancelado. Con una cita que empieza en 20 minutos, «1 hora antes» y «30 minutos antes» nacen Cancelados («Ya era tarde al agendar») y «Al registrar» y «Al inicio» siguen activos. Fuente: spec CA-7; alcance de V5 (reglas de dominio).
- **MSG-RN-04** En construcción (V5). Si el worker toma un aviso con más de 15 minutos de retraso sobre su hora, lo cancela («Llegó tarde al envío») y no lo manda. Los 15 minutos son la tolerancia por defecto de la instalación y no tienen pantalla (H-06). El reintento manual no aplica esta tolerancia. ⚠ difiere del spec: el spec no exime al reintento manual (H-31). Fuente: spec §8.1; alcance de V5 (decisión 8).
- **MSG-RN-05** En construcción (V5). Reprogramar una cita cancela los avisos Pendientes de la versión anterior («Cita reprogramada») y crea los nuevos «1 hora antes», «30 minutos antes» y «Al inicio» con las horas nuevas, más el aviso de «Reprogramación» si su plantilla está habilitada. «Al registrar» no se repite. Fuente: spec §8.1, D-21, CA-7, CA-19.
- **MSG-RN-06** En construcción (V5). Cancelar la cita deja Cancelados («Cita cancelada») solo los avisos Pendientes. Fuente: spec CA-7.
- **MSG-RN-07** En construcción (V5). Cerrar la cita como Realizada o No asistió cancela sus avisos Pendientes («Cita cerrada») y marca los demás con la nota de que la cita cambió. ⚠ difiere del spec: el motivo «cita cerrada» no está entre los del spec (H-31). Fuente: alcance de V5 (decisión 6); ver CIT-RN-13.
- **MSG-RN-08** En construcción (V5). Lo que ya salió no se retira. Un aviso Enviando, Aceptado o Enviado cuya cita se reprogramó o canceló conserva su estado y muestra la marca «La cita cambió después del envío». Un aviso que se estaba enviando cuando la cita cambió termina Aceptado con esa marca. Fuente: spec §8.1, §3.7, CA-19.
- **MSG-RN-09** En construcción (V5). Si se cambia el vendedor de la cita antes de que salga un aviso al personal, el aviso se envía al teléfono del vendedor nuevo, sin crear otro aviso: el teléfono se resuelve en el momento de enviar. Fuente: spec §8.1, CA-19; alcance de V5 (casos de uso).
- **MSG-RN-10** En construcción (V5). El teléfono del personal sale de su ficha de usuario y el del cliente, de su ficha de cliente. Un usuario sin teléfono no recibe avisos: sus avisos fallan por teléfono inválido y al agendar se advierte «No recibirá avisos por WhatsApp». El Propietario podrá escribir el teléfono de cada usuario en Equipo. Fuente: alcance de V5 (decisión 12, pantalla Nueva cita); ver ACC-RN-15 y CIT-RN-18; H-32.
- **MSG-RN-11** En construcción (V5). El número de destino se normaliza a `52` seguido de 10 dígitos: se quitan espacios, guiones, paréntesis y el signo `+`; un número de 10 dígitos recibe el `52` al inicio (por ejemplo, `5500000000` sale como `525500000000`); uno de 12 o 13 dígitos que ya empieza con `52` se deja igual; cualquier otro valor es inválido, el aviso queda Falló y no se reintenta solo. Fuente: alcance de V5 (decisión 4); spec §8.1.
- **MSG-RN-12** En construcción (V5). Si el vendedor y el cliente tienen el mismo teléfono para un mismo aviso, solo se envía el del vendedor y el del cliente queda Cancelado («Mismo teléfono que el vendedor»). Fuente: spec §8.1.
- **MSG-RN-13** En construcción (V5). Hay cinco plantillas fijas: «Al registrar», «1 hora antes», «30 minutos antes», «Al inicio» y «Reprogramación». Solo el Propietario las edita, en Configuración → Plantillas de WhatsApp, y solo con el módulo encendido. Puede cambiar el texto, los destinatarios y si la plantilla está habilitada, y ve una vista previa con datos de ejemplo. Las variables disponibles son `{{cliente.nombre}}`, `{{cliente.telefono}}`, `{{cita.fecha}}`, `{{cita.hora}}`, `{{cita.tipo}}`, `{{salon.nombre}}`, `{{vendedor.nombre}}` y `{{evento.fechaInteres}}`; una variable desconocida se rechaza al guardar. Fuente: spec §8.1, §4.3, D-06, D-21; alcance de V5 (decisión 13).
- **MSG-RN-14** En construcción (V5). Las variables siempre producen texto: sin salón dicen «sin salón»; sin fecha de interés, «sin fecha»; el tipo dice «Visita» o «Llamada»; la fecha es larga con el día de la semana; la hora va como `HH:mm`. Fuente: alcance de V5 (decisión 13).
- **MSG-RN-15** En construcción (V5). Los textos de partida de las plantillas son los siguientes, todos dirigidos al Vendedor y habilitados:

  | Plantilla        | Texto                                                                                                                                                         |
  | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Al registrar     | Nueva cita: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}) el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}. Atiende {{vendedor.nombre}}. |
  | 1 hora antes     | En 1 hora: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.                                                                        |
  | 30 minutos antes | En 30 minutos: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.                                                                    |
  | Al inicio        | Es la hora: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}), {{salon.nombre}}.                                                                    |
  | Reprogramación   | Cita reprogramada: {{cita.tipo}} con {{cliente.nombre}}, ahora el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}.                                       |

  Fuente: alcance de V5 (modelo de datos, siembra de las cinco plantillas).

- **MSG-RN-16** En construcción (V5). Editar una plantilla actualiza la plantilla en su sitio, sin versiones, y queda en la auditoría con el valor anterior y el nuevo. Cada aviso guarda el texto exacto que se envió, así que editar una plantilla no cambia lo ya enviado. Con la plantilla deshabilitada al momento de enviar, el aviso queda Cancelado («Plantilla deshabilitada») y no Falló. ⚠ difiere del spec: la tabla de §8.1 pone este caso a la vez en Falló y en Cancelado; el alcance elige Cancelado (H-31). Fuente: alcance de V5 (decisiones 5 y 9); spec §8.1.
- **MSG-RN-17** En construcción (V5). Al enviarse, un aviso pasa a Aceptado cuando el proveedor lo recibe. Un minuto después el worker consulta su estado, hasta cinco veces: si el proveedor lo entregó pasa a Enviado; si informa que falló, a «El proveedor no lo entregó»; si no se resuelve, queda Aceptado. Una conciliación diaria revisa los Aceptados de más de 24 horas. Fuente: spec §8.1, §8.3, CA-7; alcance de V5 (worker).
- **MSG-RN-18** En construcción (V5). Los errores se reintentan solos hasta cinco intentos en total: un rechazo definitivo del proveedor no se reintenta y queda Falló; la limitación de ritmo y los errores transitorios se reintentan con espera creciente; la falta de respuesta se reintenta con la misma clave de envío mientras no pasen 24 horas, para no duplicar el mensaje. Al agotar los intentos, el aviso queda Falló, o Incierto si lo último fue falta de respuesta, y el trabajo pasa a una cola de inspección. El último error queda visible en Mensajes. Fuente: spec §8.1, CA-7, CA-19.
- **MSG-RN-19** En construcción (V5). El Propietario y el Administrador pueden «Reintentar» un aviso Falló o «El proveedor no lo entregó». El reintento usa una clave de envío nueva y cuenta los intentos desde cero; si el plan de implementación se mantiene, un aviso que ya no admite reintento dice «Este aviso no se puede reintentar.». Un aviso Incierto dentro de sus primeras 24 horas se reintenta con la misma clave. Cada acción pide confirmación con resumen y queda auditada. Fuente: spec §8.1, §7.2; alcance de V5 (`retryMessage`).
- **MSG-RN-20** En construcción (V5). Un aviso Incierto nunca se reenvía solo. El Propietario y el Administrador lo concilian con «Confirmar enviado» (pide una nota obligatoria y pasa a Enviado) o «Reenviar como nuevo» (clave nueva, vuelve a Pendiente). Ambas quedan auditadas. Fuente: spec §8.1, §3.7, CA-19.
- **MSG-RN-21** En construcción (V5). La pantalla Mensajes tiene seis pestañas: Pendientes, Aceptados, Enviados, Fallidos (incluye «El proveedor no lo entregó»), Inciertos y Cancelados. Cada fila indica el aviso («Al registrar», «1 hora antes», «30 minutos antes», «Al inicio» o «Reprogramación»), el destinatario (Vendedor o Cliente y su teléfono), la cita (cliente y fecha), el estado en texto, el motivo o el error, los intentos y la marca de que la cita cambió. Solo la ven el Propietario y el Administrador, con el alcance de la cita. Fuente: spec §7.2, CA-1; alcance de V5 (pantallas).
- **MSG-RN-22** En construcción (V5). Con el módulo Notificaciones apagado: Mensajes y Plantillas de WhatsApp desaparecen de la navegación y sus acciones se rechazan; las citas no generan avisos nuevos; un aviso ya programado que despierta queda Cancelado («Mensajes apagados») sin enviarse; y los trabajos programados del worker siguen existiendo pero no hacen nada. La pantalla Citas sigue igual. ⚠ difiere del spec: D-24 dice que el worker no programa las colas del módulo apagado y el alcance las deja programadas (H-30). Fuente: alcance de V5 (decisiones 3 y 7); spec D-24.
- **MSG-RN-23** En construcción (V5). El envío usa un proveedor simulado en desarrollo y en pruebas, y el de Lebytek en una instalación real, según la variable de entorno de la instalación. La puerta de V5 prueba solo el simulado y un servidor local que imita a Lebytek; el envío real lo prueba el usuario en staging. Cita Ágil no crea las instancias de Lebytek. Fuente: spec §8.1; alcance de V5 (decisiones 10 y 11).

## Límites actuales

- **Todo es En construcción (V5)**: no hay Mensajes, ni plantillas, ni envío. Lo escrito puede cambiar antes de entregarse.
- **Sin panel del proveedor simulado**: el spec prevé un panel de inspección en desarrollo; V5 lo omite (H-33).
- **Sin versiones de plantilla**: se editan en su sitio (H-33).
- **Sin recordatorios de cobro, avisos de evento al cliente ni envío de PDF por la API**: entregas posteriores (spec §2.2).
- **Alertas por webhook y el pendiente «mensajes inciertos» en Inicio** para P y A: V7 y V9.
- **Tolerancia de avisos tardíos**: valor por defecto sin pantalla (H-06).

## Dónde se ve

- Mensajes: `/mensajes`, dentro del menú «Más».
- Detalle de una cita (`/citas/[id]`): los avisos de la cita con estado, motivo y marca de cambio.
- Configuración → Plantillas de WhatsApp (`/configuracion/plantillas-whatsapp`) y Equipo (`/configuracion/equipo`), para el teléfono del usuario. Rutas del plan de implementación; pueden cambiar.
- Configuración → Apariencia, sección Módulos: el interruptor Notificaciones (existe hoy, sin efecto visible hasta V5; ver CFG-RN-20).

## Referencias

- Spec del producto §2.1, §3.7, §4.3, §7.2, §8.1, §8.3; decisiones D-06, D-21, D-24 (en [docs/decisions.md](../decisions.md)); criterios CA-1, CA-7, CA-19, CA-23.
- Alcance de la entrega: [V5 citas y WhatsApp](../superpowers/plans/2026-10-20-v5-citas-whatsapp-scope.md) (decisiones 2 a 15 y reglas de dominio). Plan: [V5 implementación](../superpowers/plans/2026-10-20-v5-citas-whatsapp-implementation.md).
- Páginas relacionadas: [Citas](citas.md), [Configuración](configuracion.md), [Acceso y equipo](acceso-y-equipo.md).
- Pruebas: aún no existen en este árbol. El alcance de V5 prevé pruebas de base de datos para CA-7, CA-19, CA-1 y CA-23, pruebas unitarias de las horas de los avisos, del teléfono y de las plantillas, y un recorrido en móvil. QA las cubrirá cuando V5 se fusione.
