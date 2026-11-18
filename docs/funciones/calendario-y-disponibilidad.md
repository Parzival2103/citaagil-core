# Calendario y disponibilidad

> Estado: Disponible (V1, V2, V3; abonos en revisión: V6a) · Revisado: 2026-10-27 contra `85d23d2` · Fuente: spec §3.1, §3.2, §4.3, §5.2, §5.3, §5.4, §7.2, D-03, D-04, D-14, D-15, D-16, D-17, D-23, CA-2, CA-3, CA-5, CA-14, CA-23, alcance de V6a

## Qué resuelve

El calendario muestra qué fechas de cada salón están libres, cuáles solo interesan a un cliente y cuáles ya están ocupadas. Apartar una fecha la reserva por un plazo; si el cliente no deja un abono a tiempo, la fecha se libera sola. Dos reservas no pueden ocupar el mismo salón al mismo tiempo, ni siquiera por los minutos de montaje y limpieza. El Propietario y el Administrador pueden además extender o confirmar un apartado, reprogramarlo, cancelarlo, bloquear una fecha sin reserva y marcar un evento como realizado.

## Quién puede hacerlo

| Acción                                                             | Propietario | Administrador      | Vendedor           |
| ------------------------------------------------------------------ | ----------- | ------------------ | ------------------ |
| Ver el calendario, la agenda y la hoja de un día                   | Sí          | Sí, en sus salones | Sí, en sus salones |
| Apartar una fecha y volver a apartar un apartado vencido           | Sí          | Sí, en sus salones | Sí, en sus salones |
| Re-apartar un vencido registrando un abono («Re-apartar y abonar») | Sí          | Sí, en sus salones | No                 |
| Extender un apartado, con o sin abono                              | Sí          | Sí, en sus salones | No                 |
| Confirmar un apartado sin anticipo                                 | Sí          | Sí, en sus salones | No                 |
| Reprogramar un apartado o un confirmado (fecha, horario o salón)   | Sí          | Sí, en sus salones | No                 |
| Cancelar un evento, con o sin cargo                                | Sí          | Sí, en sus salones | No                 |
| Marcar un evento como realizado a mano                             | Sí          | Sí, en sus salones | No                 |
| Bloquear una fecha y quitar un bloqueo                             | Sí          | Sí, en sus salones | No                 |

Vencer apartados y completar eventos al terminar lo hace el sistema (el worker), no una persona (CAL-RN-23).

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Estados y cambios de estado

El estado de la reserva (`Event.status`) es independiente de la etapa comercial del cliente y de lo que debe. Las palabras de la tabla son las de la insignia que se ve en el evento.

```mermaid
stateDiagram-v2
    [*] --> Borrador : captura rapida
    Borrador --> Cotizado : primera linea de precio
    Borrador --> Apartado : Apartar
    Cotizado --> Apartado : Apartar
    Vencido --> Apartado : Re-apartar
    Apartado --> Apartado : Extender o Reprogramar
    Apartado --> Confirmado : abono al anticipo minimo o Confirmar sin anticipo
    Apartado --> Vencido : plazo cumplido sin abonos
    Confirmado --> Confirmado : Reprogramar
    Confirmado --> Realizado : termina la ocupacion
    Borrador --> Cancelado : Cancelar
    Cotizado --> Cancelado : Cancelar
    Apartado --> Cancelado : Cancelar
    Confirmado --> Cancelado : Cancelar
    Realizado --> [*]
    Cancelado --> [*]
```

Apartado, Confirmado y Realizado ocupan el salón. Borrador, Cotizado, Vencido y Cancelado no. «Vencido», «Cancelado» y «Realizado» no tienen salida salvo «Re-apartar» desde Vencido.

| Desde                                    | Hacia      | Quién                                                | Qué lo dispara                                                                                                                                                       |
| ---------------------------------------- | ---------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (alta)                                   | Borrador   | P, A, V                                              | «Guardar borrador» en «Nueva reserva» (ver EVT-RN-01).                                                                                                               |
| Borrador                                 | Cotizado   | P, A, V                                              | Primera línea de precio con importe mayor a cero (ver EVT-RN-07).                                                                                                    |
| Borrador, Cotizado, Vencido              | Apartado   | P, A, V (con abono en un Vencido: P, A)              | «Apartar» o «Re-apartar», con o sin «Registrar abono ahora». Ocupa el salón y fija el vencimiento.                                                                   |
| Apartado                                 | Apartado   | P, A                                                 | «Extender apartado»: nuevo vencimiento. «Reprogramar»: otra fecha, horario o salón; el vencimiento no cambia.                                                        |
| Apartado                                 | Confirmado | P, A, V (al registrar el abono; el sistema confirma) | Un abono que, sumado a lo cobrado, llega al anticipo mínimo (ver [Pagos y saldo](pagos-y-saldo.md)). Quita el vencimiento.                                           |
| Apartado                                 | Confirmado | P, A                                                 | «Confirmar sin anticipo», con motivo.                                                                                                                                |
| Apartado                                 | Vencido    | Sistema                                              | Se cumple el plazo y el evento no tiene dinero cobrado. Lo hace el worker cada minuto, o en el momento en que alguien intenta apartar o reprogramar sobre esa fecha. |
| Confirmado                               | Confirmado | P, A                                                 | «Reprogramar».                                                                                                                                                       |
| Confirmado                               | Realizado  | Sistema                                              | Termina la ocupación del salón (incluye la limpieza). Lo hace el worker cada hora.                                                                                   |
| Confirmado                               | Realizado  | P, A                                                 | «Marcar realizado», disponible cuando ya terminó la ocupación.                                                                                                       |
| Borrador, Cotizado, Apartado, Confirmado | Cancelado  | P, A                                                 | «Cancelar evento», con motivo y cargo opcional. Libera la fecha si estaba ocupada.                                                                                   |

## Reglas

- **CAL-RN-01** El calendario abre en la vista «Mes» del mes actual, con la cuadrícula de lunes a domingo, o en «Agenda», una lista de los próximos 60 días a partir de hoy ordenada por fecha. Con la agenda vacía dice «Sin eventos en los próximos 60 días» y «Hasta el … no hay eventos registrados.», con el botón «Nueva reserva». La agenda no lista bloqueos. Fuente: spec §7.2.
- **CAL-RN-02** ⚠ difiere del spec. Cada día del mes marca con un punto de color, grande para verse de un vistazo, lo que hay en él, y la leyenda y la descripción accesible de cada día lo dicen con palabras («1 apartado, 1 bloqueo»; «libre» si no hay nada). Los tipos son tres: Apartado en rojo (eventos confirmados y realizados), Pendiente en amarillo (borradores y cotizaciones, que aún no ocupan, y apartados sin confirmar, que sí ocupan la fecha) y Bloqueo en negro. Las citas se pintan también como Pendiente (amarillo), sin leyenda propia: en la hoja del día se distinguen porque dicen «Cita · hora · salón». Solo se ven si el plan incluye citas (módulo de citas activo) y la persona puede agendarlas, dentro de su alcance (el Vendedor ve las suyas; con el selector de salón, solo las de ese salón); se muestran las programadas, realizadas y en las que el cliente no llegó, no las canceladas. Ojo: un evento con insignia «Apartado» se pinta como Pendiente. Los eventos Vencido y Cancelado no se pintan. El spec habla de chips con texto y de filtros por salón y por estado; el código no tiene chips y no tiene filtro por estado. Ver H-24 y H-08. Fuente: spec §7.2, D-25.
- **CAL-RN-03** El calendario solo muestra lo que cae en los salones de la persona: el Propietario ve todos; el Administrador y el Vendedor, los suyos. Si tienen más de un salón aparece un selector de salón con la opción «Todos», que son todos los salones de esa persona. Fuente: spec §4.2, D-02, CA-1.
- **CAL-RN-04** Tocar un día sin nada abre directamente la hoja «Nueva reserva», con la fecha de ese día. Los días anteriores a hoy, en la zona de la empresa, se ven atenuados y no abren una reserva nueva: tocar uno abre la hoja del día para ver lo que ya tiene (o, si solo tiene un evento, ese evento). Tocar un día con exactamente un evento (o una cita) lleva directo a su pantalla, sin hoja: un día pasado con un solo evento también. Tocar un día con más de un elemento, o cuyo único elemento es un bloqueo (no tiene pantalla propia), abre la hoja del día con la lista (cliente, estado y salón; las citas, «Cita · hora · salón») y cada cita lleva a su pantalla y los botones «Nueva reserva» y, para Propietario y Administrador, «Bloquear esta fecha»; en un día pasado, «Nueva reserva» abre la hoja en hoy, como el botón de la cabecera. Un día sin eventos, citas ni bloqueos dice «Sin eventos este día.». Un día cuenta como libre solo si no tiene interés ni ocupación real: un evento que cruza la medianoche, o cuyo montaje o limpieza cae en el día siguiente, también pinta ese día y lo muestra en la lista como «evento del …». Fuente: spec §7.2 (r21); correcciones de V2 (C-6).
- **CAL-RN-05** Apartar una fecha ocupa el salón y le da vencimiento. El evento pasa a Apartado, la cabecera dice «Apartado vence:» con la fecha y la hora límite y «Ocupa el salón:» con el tramo que ocupa (con el montaje y la limpieza incluidos). Pueden apartar el Propietario, el Administrador y el Vendedor, desde un Borrador, un Cotizado o un Vencido. La fecha del evento tiene que ser hoy o un día posterior, en la zona que el evento tiene guardada; si es anterior, apartar o re-apartar dice «Elige hoy o un día posterior» y no ocupa nada. Fuente: spec §3.2, D-03, D-04.
- **CAL-RN-06** El vencimiento son las horas de apartado que el Propietario fija en Políticas (hoy 48) desde que se aparta, y otras tantas contadas desde el momento de extender, no desde el vencimiento anterior. Cambiar las horas en Políticas no mueve el vencimiento de un apartado ya hecho; valen desde el próximo apartado o la próxima extensión (CFG-RN-10). Fuente: spec §2.1, §3.2, §5.3, D-04; diseño V6.5.
- **CAL-RN-07** Según cómo se rente el salón, apartar pide distinto. Con «Día completo» no pide nada («Se aparta el día completo.»). Con «Por horario» pide «Hora de inicio», «Hora de fin» y, si cruza la medianoche, «Termina al día siguiente (cruza la medianoche)». Si falta una hora dice «Indica la hora de inicio y la hora de fin»; si el fin no es al menos 15 minutos posterior al inicio, «El fin debe ser posterior al inicio (mínimo 15 min)»; si la ocupación pasa de 7 días, «La ocupación no puede exceder 7 días». Los salones por turnos no se pueden apartar (CAL-RN-24). Fuente: spec §5.2 (I-01b), §5.3, D-03.
- **CAL-RN-08** Dos apartados que se cruzan en el mismo salón no pueden coexistir: si dos personas apartan al mismo tiempo, una gana y la otra ve «<Salón> ya está ocupado el <fecha>», por ejemplo «Salón Jardín Demo ya está ocupado el sábado 14 de noviembre de 2026». Dos tramos contiguos, uno que termina cuando empieza el otro, no chocan. Otro salón no choca. Un bloqueo administrativo también cuenta como ocupado, en los dos sentidos. Repetir el envío del formulario con la misma clave no aparta dos veces. Fuente: spec §5.2 (I-01), §5.5, D-03, CA-2.
- **CAL-RN-09** El montaje y la limpieza del salón se suman a la ocupación, así que dos reservas se cruzan si sus tramos más esos minutos se traslapan. Los minutos que valían al apartar quedan guardados con la ocupación: cambiar después el montaje o la limpieza del salón no mueve las ocupaciones ya hechas. Fuente: spec §5.3, D-03, CA-2.
- **CAL-RN-10** Si el plazo del apartado se cumple y el evento no tiene dinero cobrado, pasa a Vencido y la fecha queda libre. Lo hace el worker cada minuto (la espera normal es de hasta dos minutos) o, sin esperarlo, en el momento en que alguien intenta apartar o reprogramar otro evento sobre esa fecha. En el Historial queda «Apartado vencido» con quien lo hizo, por ejemplo «worker:holds.expire». El evento conserva su fecha y el sistema guarda cuándo venció. Un abono en revisión (PAG-RN-32) cuenta como dinero: mientras haya uno, el apartado no vence solo. Fuente: spec §3.2, D-04, CA-3, CA-23.
- **CAL-RN-11** ⚠ difiere del spec. Un apartado vencido que sí tiene dinero cobrado no vence solo y sigue ocupando el salón: otro apartado sobre esa fecha choca, y el detalle del evento dice «Apartado vencido con abono: decide un administrador.». El Vendedor no puede registrar un abono ahí («El apartado venció. Pide a un administrador que lo extienda junto con el abono.»); el Propietario y el Administrador tampoco pueden registrar un abono suelto en un vencido y reciben «El apartado venció. Usa «Extender apartado» con «Registrar abono ahora».»; el Propietario y el Administrador deciden entre extender, confirmar sin anticipo, o cancelar y devolver. El criterio del sistema es el dinero neto cobrado mayor a cero, no que exista algún abono registrado: si todos los abonos se anulan o se devuelven, el apartado vuelve a vencer solo. El aviso se ve en el detalle del evento; Inicio lo lista solo cuando el dinero está únicamente en un abono en revisión (PAG-RN-35). Si el dinero está solo en un abono en revisión, el apartado tampoco vence y el detalle dice «Apartado vencido con abono en revisión: un administrador debe aceptarlo o rechazarlo.» (PAG-RN-35). Ver H-22 y H-23. Fuente: spec §3.2, D-14, CA-3.
- **CAL-RN-12** Extender un apartado es del Propietario y del Administrador. Piden un «Motivo» (de 3 a 500 caracteres) y el vencimiento pasa a ser ahora más las horas del apartado (CAL-RN-06). Funciona también con un apartado vencido que el worker todavía no ha liberado. Si el evento ya es Vencido, no se extiende: se usa «Re-apartar». Fuente: spec §3.2, D-04.
- **CAL-RN-13** Confirmar sin anticipo es del Propietario y del Administrador, desde Apartado y con un «Motivo» obligatorio. El evento pasa a Confirmado, el vencimiento desaparece, la ocupación no cambia y el sistema solicita el contrato si la emisión automática del contrato está activa. El detalle deja visible «Confirmado sin anticipo completo: faltan … para el anticipo mínimo.» mientras no se alcance el anticipo. Fuente: spec §3.2, D-04, D-14.
- **CAL-RN-14** Disponible (V3). Apartar, extender y re-apartar pueden hacerse junto con un abono en una sola operación: la casilla «Registrar abono ahora» cambia los botones a «Apartar y abonar», «Extender y abonar» y «Re-apartar y abonar». Si el abono falla, no queda ni apartado ni abono. Si el abono alcanza el anticipo mínimo, el evento queda Confirmado de una vez. «Re-apartar y abonar» es solo del Propietario y del Administrador y pide motivo («Re-apartar con abono lo hace un administrador»). Un borrador o cotización no recibe abonos sueltos: «Aparta la fecha y registra el abono en el mismo paso.». Las reglas del abono mismo están en [Pagos y saldo](pagos-y-saldo.md). Fuente: spec §3.2, D-15, CA-3, CA-16.
- **CAL-RN-15** Reprogramar un apartado o un confirmado es del Propietario y del Administrador: se elige la «Nueva fecha», el salón destino (si hay más de uno) y, en salones «Por horario», el horario. La fecha, la ocupación y el salón cambian juntos o no cambia nada. El evento no choca consigo mismo, así que correrlo dos horas aunque se traslape con su propio horario original funciona. Si la nueva fecha choca con otra reserva, se rechaza con el mensaje de CAL-RN-08 y todo queda como estaba. Un salón fuera del alcance del Administrador dice «Este salón está fuera de tu alcance». La nueva fecha es hoy o un día posterior, en la zona del evento; una fecha anterior se rechaza con «Elige hoy o un día posterior». Reprogramar no cambia el vencimiento de un apartado. Fuente: spec §3.2, §5.2 (I-01), CA-5.
- **CAL-RN-16** Un apartado ya vencido no se reprograma: dice «El apartado venció; extiéndelo primero». Si un evento se cancela mientras otra persona lo reprograma, la segunda operación recibe «El evento cambió de estado. Recarga la página e inténtalo de nuevo.». Fuente: spec §3.2, CA-5; correcciones de V2 (D-A).
- **CAL-RN-17** Cancelar es del Propietario y del Administrador, desde Borrador, Cotizado, Apartado o Confirmado. El formulario «Cancelar evento» pide «Motivo de cancelación» (de 3 a 500 caracteres) y un «Cargo por cancelación (opcional)» que, vacío, es 0 y como máximo el total contratado: si lo pasa dice «El cargo no puede exceder lo contratado (…)». Al cancelar se libera la fecha, los abonos no se tocan y las devoluciones se hacen aparte. No hay penalizaciones automáticas. Fuente: spec §3.2, D-16.
- **CAL-RN-18** Realizado conserva la ocupación como historial: la fecha sigue ocupada y un apartado nuevo encima choca. «Marcar realizado» es del Propietario y del Administrador y solo aparece cuando ya terminó la ocupación del salón, limpieza incluida; antes dice «Podrás marcarlo como realizado cuando termine la ocupación del salón.». El worker también lo hace solo, cada hora, y en el Historial queda «Marcado como realizado». Un evento Realizado ya no admite cambios de datos ni de precio; los pagos y devoluciones siguen permitidos. Realizado no significa liquidado. Fuente: spec §3.2, D-17, CA-14, CA-23.
- **CAL-RN-19** Re-apartar un Vencido usa el mismo botón «Re-apartar» que Apartar, si la fecha sigue libre. Crea una ocupación nueva con un vencimiento nuevo; la fecha en que venció queda en el historial del evento. El Vendedor puede re-apartar sin abono; con abono solo el Propietario y el Administrador (CAL-RN-14). Fuente: spec §3.2, D-17, CA-3.
- **CAL-RN-20** El bloqueo administrativo cierra una fecha, o un horario en salones «Por horario», sin que sea una reserva. Es del Propietario y del Administrador y se abre con «Bloquear esta fecha» desde la hoja del día. Pide un «Motivo» (de 3 a 200 caracteres) y, en un salón «Por horario», el horario; en «Día completo» dice «Se bloquea el día completo.». El bloqueo cubre exactamente lo pedido, sin montaje ni limpieza. Al terminar dice «Fecha bloqueada». Se pinta en el calendario como «Bloqueo» y, como una reserva, impide apartar encima y no puede ponerse sobre un evento que ya ocupa esa fecha. Fuente: spec §4.3, §5.2 (I-01), CA-2.
- **CAL-RN-21** Quitar un bloqueo, con «Quitar bloqueo», pide confirmar con un resumen, en una ventana al centro con el fondo atenuado: «¿Quitar este bloqueo?» y «La fecha queda libre para apartar.», con «Sí, quitar bloqueo» y «No, conservar». Esc o tocar el fondo vuelven sin quitarlo y no cierran la hoja del día. Al confirmar, el bloqueo se borra y queda auditado con quién y cuándo. No toca ocupaciones de eventos. Fuente: spec §4.3, §5.2 (I-10); correcciones de V2 (C-12).
- **CAL-RN-22** Un bloqueo no libera por sí mismo un apartado vencido: si se bloquea una fecha donde hay un apartado que venció pero el worker todavía no liberó, el bloqueo choca con el mensaje de CAL-RN-08 hasta que el worker lo venza. Fuente: correcciones de V2 (D-B), spec §5.4.
- **CAL-RN-23** El worker vence y completa sin intervención: cada minuto revisa los apartados vencidos sin dinero y cada hora los confirmados cuya ocupación ya terminó. Actúa sobre eventos de cualquier salón, bajo el nombre del sistema (por ejemplo «worker:events.complete»), y tiene una lista cerrada de acciones: el sistema no puede registrar un abono ni ninguna otra acción de las personas. Si el worker no corre, los apartados y los realizados se quedan como estaban, aunque el choque al apartar encima sigue venciendo el apartado en el momento. Fuente: spec §3.2, §4.4, §8.3, CA-23.
- **CAL-RN-24** Los salones que se rentan «Por turnos» se pueden crear y editar con sus turnos (CFG-RN-07), pero no se pueden apartar, reprogramar ni bloquear desde la app. En el detalle se ve «Este salón todavía no admite apartados desde la app.», en el bloqueo «Ningún salón admite bloqueos desde la app todavía.» y, si el servidor lo recibe, «Este salón todavía no admite apartados ni bloqueos desde la app». Fuente: spec §2.1; diseño V6.5.
- **CAL-RN-25** Apartar o bloquear por primera vez en la instalación fija la zona horaria de la empresa; las fechas y horas del evento se interpretan en la zona que tenía la empresa al apartar y esa zona queda guardada en el evento. Ver CFG-RN-04. Fuente: spec §5.3, D-23.

## Límites actuales

- **Cambio de mes**: el mes se elige con las flechas «Mes anterior» y «Mes siguiente» y con un selector de mes en medio (24 meses antes y después de hoy); «Hoy» regresa al mes actual.
- **Filtro por estado y chips de texto**: el calendario solo filtra por salón y marca con puntos y leyenda (H-24).
- **Aviso al vendedor** cuando su apartado vence y **lista de pendientes** de apartados vencidos con abono para el Propietario y el Administrador: no existen (H-23). Los mensajes llegan con V5.
- **Salones por turnos**: se pueden definir en Salones, pero no se pueden apartar ni bloquear desde la app.
- **Fechas pasadas**: apartar, re-apartar y reprogramar una fecha anterior a hoy se rechazan (CAL-RN-05 y CAL-RN-15); bloquear una fecha anterior a hoy no se impide.
- **Agenda**: lista solo eventos, no bloqueos, y siempre los 60 días a partir de hoy.
- **Citas comerciales** en el calendario: En construcción (V5), fuera de esta página.

## Dónde se ve

- Calendario: `/calendario`, con «Mes» y «Agenda» en un control que se desliza: tocar cualquiera de los dos cambia a la otra vista. El mes se desvanece mientras entra la agenda, y al revés. Selector de mes con flechas y «Hoy», selector de salón (si hay más de uno) y hoja del día («Nueva reserva», «Bloquear esta fecha», «Quitar bloqueo»). Menú inferior (móvil) o lateral (escritorio): Calendario.
- Acciones de la reserva: `/eventos/[id]`. Apartar, Re-apartar, Extender apartado y Confirmar sin anticipo viven en la pestaña **Pagos**, detrás del botón «Registrar abono» (en línea en escritorio, hoja desde abajo en el teléfono). Reprogramar y Marcar realizado, en la pestaña **Acciones**, junto con Cancelar evento.
- Avisos de vencimiento y de anticipo: cabecera de `/eventos/[id]`.

## Referencias

- Spec del producto §3.1, §3.2, §4.2, §4.3, §4.4, §5.2, §5.3, §5.4, §7.2, §8.3; decisiones D-02, D-03, D-04, D-14, D-15, D-16, D-17 y D-23; criterios CA-1, CA-2, CA-3, CA-5, CA-14 y CA-23.
- Alcance de las entregas: [V1 clientes y calendario](../superpowers/plans/2026-10-14-v1-clientes-calendario-scope.md), [V2 ocupación y apartados](../superpowers/plans/2026-10-14-v2-ocupacion-apartados-scope.md), [correcciones de V2](../superpowers/plans/2026-10-16-v2-correcciones-scope.md) y [V3 pagos y saldo](../superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md).
- Pruebas por regla:
  - CAL-RN-01 a CAL-RN-04: `tests/db/events-queries.test.ts`, `tests/db/scheduling.test.ts`, `tests/unit/status-paint.test.ts`, `tests/unit/calendar-days.test.ts`, `tests/unit/day-link.test.ts`, `tests/e2e/v5.5-front.spec.ts`.
  - CAL-RN-05 a CAL-RN-09: `tests/db/hold-event.test.ts`, `tests/db/occupancy-exclusion.test.ts`, `tests/unit/scheduling-period.test.ts`.
  - CAL-RN-10, CAL-RN-11 y CAL-RN-23: `tests/db/expire-pending-review.test.ts`, `tests/db/expire-hold.test.ts`, `tests/db/hold-payments-expiry.test.ts`, `tests/db/worker-schedules.test.ts`, `tests/db/complete-event.test.ts`.
  - CAL-RN-12, CAL-RN-13 y CAL-RN-19: `tests/db/hold-lifecycle.test.ts`, `tests/db/hold-event.test.ts`.
  - CAL-RN-14: `tests/db/hold-and-pay.test.ts`.
  - CAL-RN-15 y CAL-RN-16: `tests/db/reschedule-event.test.ts`.
  - CAL-RN-17: `tests/db/cancel-event.test.ts`, `tests/e2e/v2-correcciones.spec.ts`.
  - CAL-RN-18: `tests/db/complete-event.test.ts`.
  - CAL-RN-20 a CAL-RN-22: `tests/db/admin-block.test.ts`, `tests/e2e/v2-correcciones.spec.ts`, `tests/e2e/quick-capture.spec.ts`.
  - CAL-RN-24: `tests/db/hold-event.test.ts`, `tests/db/admin-block.test.ts`, `tests/unit/scheduling-period.test.ts`.
  - CAL-RN-25: `tests/db/hold-event.test.ts`.
  - CAL-RN-02: `tests/unit/status-paint.test.ts` cubre los textos y colores, no la ausencia de chips y filtros; las demás reglas sin prueba propia las cubrirá QA.
