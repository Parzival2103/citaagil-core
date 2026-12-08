# Citas

> Estado: Disponible (V5) · Revisado: 2026-10-28 contra `bf5c52d` · Fuente: spec §2.1 (fila Citas comerciales), §3.5, §4.2, §4.3, §5.4, §7.2, D-07, D-24, CA-1, CA-15, CA-23; alcance de V5

## Qué resuelve

Una cita comercial es el compromiso de atender a un cliente, antes o aparte de una reserva: una visita al salón o una llamada, con un vendedor y a una hora. El sistema evita que un mismo vendedor quede en dos citas a la vez y avisa por WhatsApp (ver [Mensajes de WhatsApp](mensajes-whatsapp.md)). Una cita no aparta ni ocupa fecha: apartar el salón sigue siendo cosa del evento.

V5 está en `main`. Las reglas de abajo se escribieron desde el alcance y el plan; al usarlas en QA, contrastar con el código y anotar hallazgos si difieren.

## Quién puede hacerlo

| Acción                                                        | Propietario | Administrador          | Vendedor                                                                  |
| ------------------------------------------------------------- | ----------- | ---------------------- | ------------------------------------------------------------------------- |
| Ver la lista de Citas                                         | Sí          | Sí, las de sus salones | Sí: las propias con detalle; las de un compañero en su alcance, solo fila |
| Crear, editar, reprogramar, cancelar y cerrar una cita propia | Sí          | Sí                     | Sí                                                                        |
| Hacer lo mismo con la cita de otro vendedor                   | Sí          | Sí, en su alcance      | No; solo ve fila si comparten alcance                                     |
| Cambiar el vendedor de una cita (con motivo)                  | Sí          | Sí, en su alcance      | No                                                                        |
| Agendar de todos modos una cita que se encima, con motivo     | Sí          | Sí, en su alcance      | No                                                                        |
| Ver los avisos de WhatsApp de una cita                        | Sí          | Sí, en su alcance      | No                                                                        |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

Los permisos se llaman `appointment.write` (Vendedor y superiores: citas propias) y `appointment.manage` (Administrador y superiores: citas de otros, cambiar vendedor y encimar con motivo).

## Estados y cambios de estado

```mermaid
stateDiagram-v2
    [*] --> Programada : Agendar cita
    Programada --> Programada : Reprogramar o editar datos
    Programada --> Realizada : Marcar realizada
    Programada --> NoAsistio : No asistió
    Programada --> Cancelada : Cancelar
```

| Desde      | Hacia      | Quién                                   | Qué lo dispara                                                                          |
| ---------- | ---------- | --------------------------------------- | --------------------------------------------------------------------------------------- |
| (alta)     | Programada | P, A, V (V solo para sí mismo)          | «Agendar cita» (o «Agendar de todos modos» si P o A anulan el aviso de solapamiento).   |
| Programada | Programada | Dueño de la cita; P, A sobre cualquiera | «Reprogramar» (fecha, hora o duración) sube la versión de la cita; «Editar» no la sube. |
| Programada | Realizada  | Dueño de la cita; P, A sobre cualquiera | «Marcar realizada», solo desde la hora de inicio.                                       |
| Programada | No asistió | Dueño de la cita; P, A sobre cualquiera | «No asistió», solo desde la hora de inicio.                                             |
| Programada | Cancelada  | Dueño de la cita; P, A sobre cualquiera | «Cancelar», con motivo y confirmación con resumen.                                      |

Realizada, No asistió y Cancelada son finales: no se reabren (spec §3.5).

## Reglas

- **CIT-RN-01** Toda cita es una Visita o una Llamada. Fuente: spec §2.1; alcance de V5 (Nueva cita).
- **CIT-RN-02** Para agendar se elige el cliente (buscándolo por teléfono o dándolo de alta ahí mismo con nombre y teléfono), el tipo, la fecha, la hora y la duración. La fecha de la cita es hoy o un día posterior, en la zona de la empresa; una fecha anterior se rechaza con «Elige hoy o un día posterior». El teléfono del alta rápida sigue la regla de México de [Clientes](clientes.md) (CLI-RN-01): se puede escribir con máscara, con `52`, `+52`, `01` o `521` y queda en 10 dígitos. Son opcionales el salón, la fecha de interés y las notas. Si el teléfono del alta rápida ya existe, el plan de implementación prevé pedir que se elija a ese cliente y no crear otro. Puede cambiar. Fuente: spec §2.1, §7.2; alcance de V5 (pantalla Nueva cita); ver CLI-RN-01 y CLI-RN-04.
- **CIT-RN-03** La duración por defecto es de 60 minutos y viene de la configuración de la instalación; al agendar se puede cambiar para esa cita. Ese valor por defecto ya existe en la base, pero no tiene pantalla para editarlo (H-06). Fuente: spec D-07, §5.1; alcance de V5.
- **CIT-RN-04** El salón de una cita es opcional (una llamada normalmente no lo lleva) y, si se elige, debe estar dentro del alcance de quien agenda. Una cita sin salón cuenta dentro del alcance de los salones de su vendedor: la ve el Propietario y quien comparta al menos un salón con ese vendedor. En pantalla se escribe «Sin salón». Fuente: spec §2.1, §4.2; alcance de V5 (permisos).
- **CIT-RN-05** Una cita no ocupa el salón ni aparece en Calendario: no aparta la fecha, no choca con eventos ni bloquea a otras citas del mismo salón. Dos vendedores distintos pueden tener citas a la misma hora en el mismo salón. Su lista vive en Citas. Fuente: spec §3.5, D-07, CA-15; alcance de V5 (decisión 17).
- **CIT-RN-06** El vendedor de la cita es quien la agenda cuando es Vendedor. El Propietario y el Administrador pueden elegir a otro usuario que atienda el salón (o, sin salón, alguno de los salones de ese vendedor). Cambiar el vendedor después es acción de P y A, con motivo. Fuente: spec §4.3; alcance de V5 (casos de uso `scheduleAppointment` y `changeAppointmentSeller`).
- **CIT-RN-07** Un mismo vendedor no puede tener dos citas encimadas. Se compara el tramo de cada cita (de su hora de inicio a la hora de inicio más su duración) contra las demás citas Programadas de ese vendedor; dos citas pegadas, una justo al terminar la otra, no chocan. Al reprogramar no cuenta la propia cita. Si hay choque, el plan de implementación prevé el mensaje «Se encima con otra cita del mismo vendedor el … a las ….» con la fecha y hora de la cita que choca. Fuente: spec D-07, CA-15; alcance de V5 (reglas de dominio).
- **CIT-RN-08** El Propietario y el Administrador pueden agendar de todos modos una cita que se encima, escribiendo un motivo (botón «Agendar de todos modos»). El motivo queda en la cita y en la auditoría. El Vendedor no puede: solo cambia la hora. Fuente: spec D-07, §4.3, CA-15; alcance de V5.
- **CIT-RN-09** Dos citas del mismo vendedor que se intentan guardar a la vez no se cuelan: la segunda espera a que termine la primera y, si se encima, se rechaza igual que en CIT-RN-07. Fuente: spec §5.4, CA-15.
- **CIT-RN-10** Solo una cita Programada se puede reprogramar, cancelar o cerrar; en los demás estados la acción se rechaza. Reprogramar vuelve a revisar el solapamiento y recalcula los avisos (ver MSG-RN-05); la nueva fecha es hoy o un día posterior, igual que al agendar. Fuente: spec §3.5; alcance de V5 (casos de uso).
- **CIT-RN-11** «Editar» cambia el tipo, el salón (dentro del alcance), la fecha de interés y las notas sin reprogramar y sin tocar los avisos: cada aviso se redacta con los datos del momento en que se arma. Cambiar la fecha, la hora o la duración es siempre «Reprogramar». Fuente: alcance de V5 (decisión 18).
- **CIT-RN-12** Una cita solo se cierra como Realizada o No asistió desde su hora de inicio. Antes de esa hora, el plan de implementación prevé el mensaje «Podrás cerrarla cuando empiece la cita.». Fuente: alcance de V5 (decisión 6); spec §3.5.
- **CIT-RN-13** Cerrar una cita como Realizada o No asistió cancela sus avisos pendientes y marca los demás con la nota de que la cita cambió. ⚠ difiere del spec: el spec solo describe cancelar los pendientes al reprogramar o cancelar la cita; el motivo «cita cerrada» lo añade el alcance (H-31). Fuente: alcance de V5 (decisión 6); spec §8.1.
- **CIT-RN-14** Cancelar una cita pide un motivo y una confirmación que resume la cita, en una ventana al centro con el fondo atenuado. Cerrarla como Realizada o No asistió también pide confirmar en una ventana al centro («No se puede deshacer.»). La cita cancelada conserva su historial y no se borra. Fuente: spec §3.5, §4.3; alcance de V5 (detalle de cita).
- **CIT-RN-15** Cada persona ve solo lo que está dentro de su alcance. Fuera del salón no se revela el registro. El Administrador ve las citas de sus salones y las sin salón de vendedores con los que comparte salón. El Vendedor actúa solo sobre las citas que tiene asignadas; las de otro vendedor fuera de su alcance no aparecen. Fuente: spec §4.2, D-20, D-34, CA-1; alcance de V5 (permisos).
- **CIT-RN-23** El vendedor ve como fila la cita de un compañero que ya estaba en su alcance: misma cita en un salón compartido, o cita sin salón de alguien con quien comparte salón. La fila muestra fecha, hora, salón si hay, estado y vendedor; no muestra cliente, teléfono ni notas, y no se puede editar ni abrir acciones. Fuente: spec §4.2, D-7, D-34.
- **CIT-RN-16** El worker y la consola no crean citas ni editan plantillas de mensajes: solo personas. Fuente: spec §4.4, CA-23.
- **CIT-RN-17** La hora y la fecha de una cita se muestran en la zona horaria de la empresa copiada a la cita al crearla; crear una cita no bloquea el cambio de zona de la empresa (a diferencia de la primera ocupación de un salón). Fuente: alcance de V5 (decisión 16); spec D-23.
- **CIT-RN-18** Si el vendedor de la cita no tiene teléfono registrado, al agendar aparece el aviso «No recibirá avisos por WhatsApp» y la cita se crea igual. Fuente: alcance de V5 (pantalla Nueva cita); ver MSG-RN-10.
- **CIT-RN-19** La pestaña «Citas» de la ficha del cliente lista las citas del cliente que están en el alcance de la persona (fecha y hora, tipo, salón o «Sin salón» y estado), dice «Sin citas registradas» cuando no hay ninguna y trae «Nueva cita» con el cliente ya puesto. Fuente: spec §7.2; alcance de V5. Ver CLI-RN-11.
- **CIT-RN-20** Inicio muestra «Próximas citas» con las 5 citas Programadas más próximas dentro del alcance de la persona. El Vendedor ve las propias con cliente y detalle; si una cita de un compañero en alcance entra en el cupo, aparece como fila (fecha, hora, salón si hay, estado y vendedor), sin cliente (ver CIT-RN-23). El Propietario y el Administrador ven las de su alcance con el mismo detalle que en Citas. Sin citas, la sección muestra «No tienes citas próximas», la frase «Las citas que agendes aparecerán aquí para que las tengas siempre a la mano.» y el botón «Nueva cita». Fuente: spec §7.2; alcance de V5.
- **CIT-RN-21** La lista de Citas muestra un día o una semana a elección («Día» / «Semana», con «Anterior», «Hoy» y «Siguiente»). Las citas se agrupan por día. En cada fila van la fecha, la hora, «Visita» o «Llamada», el salón o «Sin salón» y el estado con color (Programada, Realizada, No asistió, Cancelada). Las propias del Vendedor muestran además el cliente; la de un compañero en alcance muestra el vendedor y no el cliente, el teléfono ni las notas (ver CIT-RN-23). El Propietario y el Administrador ven el vendedor en cada fila, filtran por vendedor al elegirlo y por salón con el selector de la cabecera. Sin citas, la pantalla ofrece «Nueva cita». Fuente: spec §7.2; alcance de V5.
- **CIT-RN-22** Las citas son de Plus y Max. En Starter no se muestran Citas, «Nueva cita» ni «Próximas citas», y agendar se rechaza con «Tu plan no incluye citas». En Plus la pantalla Citas sigue y no nacen avisos de WhatsApp: eso es solo de Max (MSG-RN-22). Fuente: spec §8.1.1, D-24.

## Límites actuales

- **Contrastar con el código de V5**: el catálogo se escribió antes del merge; si una regla no coincide con `main`, anota un hallazgo.
- **Convertir una cita en evento**: no existe en V5 (alcance de V5, decisión 19). El vendedor crea el evento aparte desde la ficha del cliente.
- **Citas en el Calendario**: no aparecen ahí (CIT-RN-05).
- **Recordatorios de cobro y avisos de evento al cliente por WhatsApp**: entregas posteriores (spec §2.2).
- **Política de duración y tolerancia**: valores por defecto sin pantalla (H-06).

## Dónde se ve

- Citas: `/citas` (lista), `/citas/nueva` (alta) y `/citas/[id]` (detalle), en Plus y Max. En el detalle, el nombre va con el estado, la fecha con la hora y el salón, y «Gestionar cita» (reprogramar, editar, cambiar vendedor, cerrar y cancelar, solo si la cita sigue Programada) queda antes de los avisos. El motivo de cancelación se ve en su propio recuadro. Los avisos de WhatsApp se resumen y se abren uno por uno cuando el plan es Max. En el menú: Citas.
- Ficha del cliente (`/clientes/[id]`): sección Citas.
- Inicio (`/inicio`): tarjeta «Próximas citas».

## Referencias

- Spec del producto §2.1, §3.5, §4.2, §4.3, §4.4, §5.4, §7.2; decisiones D-07, D-20, D-23, D-24 y D-34 (en [docs/decisions.md](../decisions.md)); criterios CA-1, CA-15, CA-23.
- Alcance de la entrega: [V5 citas y WhatsApp](../superpowers/plans/2026-10-20-v5-citas-whatsapp-scope.md) (decisiones 3, 6, 14, 16, 17, 18, 19 y reglas de dominio). Plan: [V5 implementación](../superpowers/plans/2026-10-20-v5-citas-whatsapp-implementation.md).
- Páginas relacionadas: [Mensajes de WhatsApp](mensajes-whatsapp.md), [Clientes](clientes.md), [Calendario y disponibilidad](calendario-y-disponibilidad.md).
- Pruebas: `tests/db/{schedule-appointment,appointment-lifecycle,appointments-queries,appointments-schema}.test.ts`, `tests/unit/appointments-domain.test.ts` y `tests/e2e/v5-citas.spec.ts`. QA contrasta las reglas con la pantalla real (Task 11).
