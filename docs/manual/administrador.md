# Manual del administrador

> Estado: Disponible (V0–V7) · Revisado: 2026-11-26 contra `55ef2c8`; «Ver y conciliar avisos de WhatsApp» (paso de «Avisos del grupo», 1.2.0 en construcción): 2026-11-19 contra `0d8dd85` · Fuente: spec §4.3, §7.2, `qa/permisos.md`, pantallas de Clientes, Calendario, Citas, Mensajes, Cobros, Comisiones, Reportes y evento

Esta página es para quien administra la operación diaria de uno o varios salones: corrige lo que se capturó mal, mueve y cancela reservas, anula y devuelve dinero, decide qué fechas se pueden rentar, y revisa citas y avisos de WhatsApp. Antes de empezar, lee [Cómo entrar](README.md#cómo-entrar) y [Qué ves según tu rol](README.md#qué-ves-según-tu-rol). Trabajas solo en los salones que te asignó el propietario; en un salón que no tienes, la acción responde «Este salón está fuera de tu alcance» y los eventos de ese salón aparecen como página no encontrada ([regla ACC-RN-04](../funciones/acceso-y-equipo.md#reglas)).

Los ejemplos usan datos inventados: el cliente «Ana Ejemplo», el teléfono `5500000000` y el «Salón Jardín Demo».

No entras a Configuración (Empresa, Políticas, Salones, Catálogo, Equipo ni Apariencia): si abres una de esas direcciones, ves «No tienes permiso para ver esto» o una página no encontrada ([regla CFG-RN-01](../funciones/configuracion.md#reglas)). Para corregir tu nombre, tu correo, tu teléfono o tu contraseña toca el icono de persona y elige **Perfil** ([regla ACC-RN-17](../funciones/acceso-y-equipo.md#reglas)).

## Lo que haces igual que el vendedor

Todo lo que hace el vendedor lo haces tú, sin las restricciones que a él le ponen. Estas tareas están explicadas en el [manual del vendedor](vendedor.md) y no se repiten aquí:

| Tarea                                    | Dónde está                                                          |
| ---------------------------------------- | ------------------------------------------------------------------- |
| Buscar un cliente                        | [vendedor.md](vendedor.md#buscar-un-cliente)                        |
| Dar de alta un cliente                   | [vendedor.md](vendedor.md#dar-de-alta-un-cliente)                   |
| Editar un cliente y su etapa             | [más abajo](#editar-un-cliente-y-su-etapa)                          |
| Ver el calendario                        | [vendedor.md](vendedor.md#ver-el-calendario)                        |
| Guardar una reserva como borrador        | [vendedor.md](vendedor.md#guardar-una-reserva-como-borrador)        |
| Abrir un evento                          | [vendedor.md](vendedor.md#abrir-un-evento)                          |
| Guardar asistentes y notas               | [vendedor.md](vendedor.md#guardar-asistentes-y-notas)               |
| Armar el precio con paquetes y servicios | [vendedor.md](vendedor.md#armar-el-precio)                          |
| Ver el historial de un evento            | [vendedor.md](vendedor.md#ver-el-historial-de-un-evento)            |
| Apartar una fecha                        | [vendedor.md](vendedor.md#apartar-una-fecha)                        |
| Apartar y abonar                         | [vendedor.md](vendedor.md#apartar-y-abonar)                         |
| Volver a apartar un apartado vencido     | [vendedor.md](vendedor.md#volver-a-apartar-un-apartado-vencido)     |
| Registrar un abono (con la fecha de hoy) | [vendedor.md](vendedor.md#registrar-un-abono)                       |
| Ver lo cobrado y lo que falta            | [vendedor.md](vendedor.md#ver-lo-cobrado-y-lo-que-falta)            |
| Ver, descargar y compartir un documento  | [vendedor.md](vendedor.md#ver-descargar-y-compartir-un-documento)   |
| Reintentar un documento que no se generó | [vendedor.md](vendedor.md#reintentar-un-documento-que-no-se-generó) |
| Emitir el contrato a mano                | [vendedor.md](vendedor.md#emitir-el-contrato-a-mano)                |
| Generar un estado de cuenta              | [vendedor.md](vendedor.md#generar-un-estado-de-cuenta)              |
| Agendar una cita propia                  | [vendedor.md](vendedor.md#agendar-una-cita)                         |
| Ver las citas de un cliente              | [vendedor.md](vendedor.md#ver-las-citas-de-un-cliente)              |

Lo que cambia para ti respecto al vendedor:

- En «Armar el precio» ves también «Importe libre» y «Descuento», y no tienes tope de descuento. Se explican abajo en «Cotizar con importe libre o con descuento».
- Al apartar, la casilla «Registrar abono ahora» también aparece en «Re-apartar» y en «Extender apartado».
- En «Registrar un abono» ves el campo «Fecha efectiva».
- No te aparece el aviso «Sin acciones de reserva en este estado.» en un apartado o un confirmado, porque tienes las acciones de las tareas siguientes. Sí lo ves en un evento Realizado o Cancelado, donde ya no queda ninguna acción.
- En «Citas» ves las de tus salones (y las sin salón de vendedores con los que compartes salón), puedes filtrar por «Vendedor», cambiar el vendedor de una cita y agendar aunque se encima escribiendo «Motivo para encimar».
- Con Notificaciones encendido ves «Mensajes» en Más y los avisos en el detalle de cada cita.

## Clientes

### Editar un cliente y su etapa

**Para qué:** corregir sus datos o anotar en qué punto va la venta.
**Quién:** Administrador y Propietario. El vendedor ve la ficha y no ve «Editar».

1. Abre la ficha del cliente (ver [Buscar un cliente](vendedor.md#buscar-un-cliente)).
2. Toca «Editar» en «Información del cliente». Se abre la ventana «Editar cliente» (en el teléfono sube desde abajo; en la computadora sale al centro). Cambia lo que necesites: «Nombre», «Teléfono», «Origen» o «Notas».
3. En «Etapa» elige Contactado, Cotizado, Ganado o Perdido. El sistema también la mueve sola (Ganado al registrar un abono, Perdido al cancelar una reserva), y aquí la corriges.
4. Toca «Guardar cambios».

**Al terminar ves:** la ventana se cierra, la tarjeta muestra los datos nuevos y un aviso al centro de la pantalla, «Cliente actualizado.», se va solo.
**Si algo sale mal:** «Ese teléfono ya pertenece a otro cliente:» significa que el teléfono nuevo es de otra persona; revisa el número o toca «Guardar de todos modos» y luego «Guardar cambios» (la ventana sigue abierta hasta que guardes) ([regla CLI-RN-05](../funciones/clientes.md#reglas)). La etapa es solo el seguimiento de ventas: cambiarla no mueve ninguna reserva ni lo que el cliente debe ([regla CLI-RN-06](../funciones/clientes.md#reglas)).

## Citas y mensajes

### Agendar una cita

**Para qué:** concertar una visita o una llamada con un cliente, aunque no sea tuya.
**Quién:** Administrador (en sus salones) y Propietario. El vendedor solo se agenda a sí mismo (ver [manual del vendedor](vendedor.md#agendar-una-cita)).

1. En el menú, toca «Más» y luego «Citas», o abre la ficha del cliente y toca «Nueva cita».
2. Toca «Nueva cita» si estás en la lista.
3. Elige o da de alta al «Cliente» (nombre y teléfono; el teléfono se puede escribir con máscara, con `52`, `+52`, `01` o `521` y queda en 10 dígitos).
4. En «Tipo» elige Visita o Llamada. Llena «Fecha» (hoy o un día posterior), «Hora» y «Duración (minutos)» (por defecto 60).
5. Si quieres, elige «Salón» (o deja «Sin salón»), «Vendedor», «Fecha de interés» y «Notas».
6. Toca «Agendar cita». Si el vendedor ya tiene otra cita en ese tramo, aparece el aviso de encimado: escribe el «Motivo para encimar» y toca «Agendar de todos modos».

**Al terminar ves:** el detalle de la cita Programada. Si Notificaciones está encendido, nacen los avisos de WhatsApp.
**Si algo sale mal:** «Elige otra hora: el vendedor ya tiene una cita en ese horario.» es lo que ve el vendedor (él no puede encimar). «Elige hoy o un día posterior» significa que la fecha de la cita ya pasó. «Teléfono a 10 dígitos» significa que el teléfono del cliente nuevo no es de México a 10 dígitos (un `+1` u otro largo se rechaza). «Ya existe un cliente con ese teléfono. Elígelo en la lista.» pide que uses el cliente existente ([regla CIT-RN-07](../funciones/citas.md#reglas) y [regla CIT-RN-08](../funciones/citas.md#reglas)).

### Reprogramar, editar o cancelar una cita

**Para qué:** mover la hora, corregir datos, cambiar de vendedor o dar de baja una cita Programada.
**Quién:** Administrador (en sus salones) y Propietario, sobre cualquier cita de su alcance. El vendedor solo sobre las suyas, sin «Cambiar vendedor».

1. Abre la cita desde «Citas», desde Inicio («Próximas citas») o desde la ficha del cliente.
2. Para moverla: toca «Reprogramar», cambia «Nueva fecha» (hoy o un día posterior), «Nueva hora» o «Duración (minutos)» y toca «Guardar nueva hora» (o «No cambiar»).
3. Para corregir tipo, salón, fecha de interés o notas: toca «Editar datos» y «Guardar datos».
4. Para pasar la cita a otra persona: toca «Cambiar vendedor», elige el «Vendedor», escribe el «Motivo del cambio» y toca «Cambiar vendedor».
5. Para darla de baja: toca «Cancelar cita». Se abre una ventana al centro de la pantalla, con el fondo atenuado. Escribe el «Motivo de la cancelación» y confirma con «Sí, cancelar la cita». Para volver sin cancelar, toca «No cancelar», toca el fondo o pulsa Esc.

**Al terminar ves:** la cita actualizada. Al reprogramar o cancelar, los avisos pendientes se cancelan; al reprogramar se programan otros para la nueva hora.
**Si algo sale mal:** «Elige hoy o un día posterior» significa que la nueva fecha ya pasó. Antes de la hora de inicio no aparecen «Marcar realizada» ni «No asistió». Fuera de tu alcance ves página no encontrada o «Esta cita está fuera de tu alcance» ([regla CIT-RN-10](../funciones/citas.md#reglas) y [regla CIT-RN-15](../funciones/citas.md#reglas)).

### Cerrar una cita

**Para qué:** dejar constancia de que la visita o llamada ya ocurrió o de que el cliente no asistió.
**Quién:** Administrador (en sus salones) y Propietario; el vendedor, en las suyas.

1. Abre la cita Programada **después** de su hora de inicio.
2. Toca «Marcar realizada» o «No asistió». Se abre una ventana al centro con la pregunta y «No se puede deshacer.».
3. Confirma con «Sí, marcar realizada» o «Sí, no asistió». Para volver, toca «No, volver», toca el fondo o pulsa Esc.

**Al terminar ves:** el estado Realizada o No asistió. Los avisos pendientes se cancelan.
**Si algo sale mal:** antes de la hora de inicio esos botones no aparecen ([regla CIT-RN-12](../funciones/citas.md#reglas)).

### Ver y conciliar avisos de WhatsApp

**Para qué:** revisar qué avisos salieron, reintentar los fallidos y resolver los inciertos.
**Quién:** Administrador (en sus salones) y Propietario. El vendedor no ve esta pantalla. Hace falta Notificaciones encendido.

1. En el menú, toca «Más» y luego «Mensajes».
2. Elige una pestaña: Pendientes, Aceptados, Enviados, Fallidos, Inciertos o Cancelados.
3. En un aviso Fallido (o «El proveedor no lo entregó»), toca «Reintentar» y confirma con «Sí, reintentar» (o «No reintentar»).
4. En un aviso Incierto, toca «Confirmar enviado», escribe «Cómo lo confirmaste» y «Sí, marcar enviado»; o «Reenviar como nuevo» y «Sí, reenviar».
5. Para ver lo que el sistema mandó al grupo de WhatsApp (evento, abono, gasto o cambio de detalles), toca «Avisos del grupo», arriba en Mensajes. Es una lista de solo lectura de los últimos 50, el más reciente primero, con su estado y el texto enviado; si uno falló, se ve la causa.

**Al terminar ves:** el aviso en la pestaña que corresponde a su nuevo estado. También puedes ver los avisos de una cita abriéndola (sección de avisos del detalle).
**Si algo sale mal:** sin permiso o con Notificaciones apagado, `/mensajes` responde como página no encontrada. Lo mismo pasa con «Avisos del grupo». Si dice «El operador aún no configuró el grupo de avisos.», pídele al Propietario que lo solicite al equipo de Cita Ágil ([regla MSG-RN-34](../funciones/mensajes-whatsapp.md#reglas)). «Este aviso no se puede reintentar.» significa que ya no admite reintento ([regla MSG-RN-19](../funciones/mensajes-whatsapp.md#reglas) y [regla MSG-RN-20](../funciones/mensajes-whatsapp.md#reglas)).

## Corregir y cancelar

### Extender un apartado

**Para qué:** darle más tiempo a un cliente que aún no confirma, con o sin un abono.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento con la insignia Apartado y toca «Pagos». En «Reserva» busca «Extender apartado».
2. Escribe el «Motivo» (de 3 a 500 caracteres).
3. Si el cliente deja un abono ahora, marca «Registrar abono ahora» y llena el cuadro «Abono»: «Importe», «Método», «Fecha efectiva» (vacía es hoy), «Referencia (opcional)» y «Nota (opcional)».
4. Toca «Extender apartado» (o «Extender y abonar» si marcaste la casilla).

**Al terminar ves:** la cabecera con un nuevo «Apartado vence:», 48 horas contadas desde este momento, no desde el vencimiento anterior. Si el abono alcanzó el anticipo mínimo, el evento queda Confirmado.
**Si algo sale mal:** si el evento ya dice Vencido no se extiende: se usa «Re-apartar» ([regla CAL-RN-12](../funciones/calendario-y-disponibilidad.md#reglas)). Si el abono falla, el apartado no se extiende ([regla CAL-RN-14](../funciones/calendario-y-disponibilidad.md#reglas)). Los mensajes del importe son los de «Registrar un abono» del [manual del vendedor](vendedor.md#registrar-un-abono).

### Re-apartar con abono

**Para qué:** recuperar una fecha vencida y recibir al mismo tiempo un abono del cliente.
**Quién:** Administrador (en sus salones) y Propietario. El vendedor re-aparta sin abono.

1. Abre el evento con la insignia Vencido, toca «Pagos» y «Registrar abono»; busca «Re-apartar la fecha».
2. Llena el horario si el salón es por horario.
3. Marca «Registrar abono ahora» y llena el cuadro «Abono».
4. Escribe el «Motivo» (de 3 a 500 caracteres).
5. Toca «Re-apartar y abonar».

**Al terminar ves:** el evento Apartado, o Confirmado si el abono alcanzó el anticipo, con un nuevo vencimiento. La fecha en que venció queda en el historial.
**Si algo sale mal:** si otra reserva ya tomó la fecha, ves «<Salón> ya está ocupado el <fecha>» ([regla CAL-RN-19](../funciones/calendario-y-disponibilidad.md#reglas) y [regla CAL-RN-14](../funciones/calendario-y-disponibilidad.md#reglas)).

### Confirmar sin anticipo

**Para qué:** asegurar la fecha de un cliente que aún no llega al anticipo mínimo, por una decisión tuya.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento con la insignia Apartado y toca «Pagos». En «Reserva» busca «Confirmar sin anticipo».
2. Escribe el «Motivo».
3. Toca «Confirmar sin anticipo».

**Al terminar ves:** la insignia Confirmado, sin vencimiento. Mientras falte el anticipo, la cabecera dice «Confirmado sin anticipo completo: faltan $… para el anticipo mínimo.». Si el contrato automático está encendido, el sistema lo emite.
**Si algo sale mal:** si el evento ya no está Apartado, el botón no aparece ([regla CAL-RN-13](../funciones/calendario-y-disponibilidad.md#reglas)).

### Reprogramar

**Para qué:** mover una reserva apartada o confirmada a otra fecha, horario o salón.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento Apartado o Confirmado y toca «Acciones». Busca «Reprogramar».
2. Si tienes más de un salón, elige el «Salón» de destino.
3. Elige la «Nueva fecha» (hoy o un día posterior).
4. Si el salón es por horario, escribe la «Hora de inicio» y la «Hora de fin»; marca «Termina al día siguiente (cruza la medianoche)» si hace falta.
5. Toca «Reprogramar».

**Al terminar ves:** el aviso «Evento reprogramado» al centro de la pantalla por unos segundos y la nueva fecha en la cabecera. La fecha, el horario y el salón cambian juntos o no cambia nada. El vencimiento de un apartado no se mueve.
**Si algo sale mal:**

- «<Salón> ya está ocupado el <fecha>» significa que la nueva fecha choca con otra reserva o un bloqueo; todo queda como estaba ([regla CAL-RN-15](../funciones/calendario-y-disponibilidad.md#reglas)).
- «Elige hoy o un día posterior» significa que la nueva fecha ya pasó; elige otra ([regla CAL-RN-15](../funciones/calendario-y-disponibilidad.md#reglas)).
- «El apartado venció; extiéndelo primero» significa que el plazo se cumplió ([regla CAL-RN-16](../funciones/calendario-y-disponibilidad.md#reglas)).
- «El evento cambió de estado. Recarga la página e inténtalo de nuevo.» significa que otra persona cambió la reserva a la vez; recarga y revisa.
- «Este salón está fuera de tu alcance» significa que el salón de destino no es de los tuyos.

### Marcar un evento como realizado

**Para qué:** dejar constancia de que el evento ya ocurrió.
**Quién:** Administrador (en sus salones) y Propietario. El sistema también lo hace solo cada hora cuando termina la ocupación.

1. Abre el evento Confirmado y toca «Acciones». Busca «Evento realizado».
2. Toca «Marcar realizado».

**Al terminar ves:** el aviso «Evento marcado como realizado» al centro de la pantalla por unos segundos, la insignia Realizado y, en «Historial», «Marcado como realizado». La fecha sigue ocupada. Realizado no significa que el cliente haya liquidado: los pagos y las devoluciones siguen permitidos.
**Si algo sale mal:** «Podrás marcarlo como realizado cuando termine la ocupación del salón.» significa que todavía no termina la ocupación (en «Por horario», con la limpieza incluida; en «Día completo», a la medianoche); el botón aparece cuando termine ([regla CAL-RN-18](../funciones/calendario-y-disponibilidad.md#reglas)).

### Comentar un evento realizado

**Para qué:** dejar anotado cómo salió el evento.
**Quién:** Administrador (en sus salones) y Propietario. El vendedor del evento los lee.

1. Abre el evento Realizado. En «Datos», baja a «Comentarios posteriores».
2. Escribe en «¿Cómo salió el evento?» y toca «Agregar comentario».

**Al terminar ves:** el aviso «Comentario guardado» y tu comentario arriba de la lista, con tu nombre y la fecha. No se puede editar ni borrar: para corregir, agrega otro ([regla EVT-RN-24](../funciones/eventos-y-cotizaciones.md#reglas)).
**Si algo sale mal:** «Escribe el comentario» significa que lo dejaste en blanco; «Solo se comenta un evento realizado», que el evento no está Realizado.

### Cancelar un evento

**Para qué:** dar de baja una reserva y liberar su fecha, con o sin un cargo para el cliente.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento (Borrador, Cotizado, Apartado o Confirmado). Abre la pestaña «Acciones» (solo la ven el Propietario y el Administrador, y solo mientras el evento admite la acción): ahí está el formulario «Cancelar evento».
2. Escribe el «Motivo de cancelación» (de 3 a 500 caracteres).
3. Si vas a cobrar un cargo, escríbelo en «Cargo por cancelación (opcional)». Debajo ves el máximo permitido, que es lo contratado. Vacío significa sin cargo.
4. Toca «Cancelar evento».

**Al terminar ves:** el aviso «Evento cancelado» al centro de la pantalla por unos segundos y la insignia Cancelado. La fecha queda libre. Los abonos ya recibidos no se tocan: si hay que regresar dinero, se hace aparte con «Devolución parcial» (ver «Devolver dinero de un abono»). No hay penalizaciones automáticas.
**Si algo sale mal:** «El cargo no puede exceder lo contratado (…)» significa que el cargo es mayor al total contratado ([regla CAL-RN-17](../funciones/calendario-y-disponibilidad.md#reglas)).

### Cambiar el vendedor de una reserva

**Para qué:** pasar una reserva a otro vendedor, con constancia del motivo.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento (Borrador, Cotizado, Apartado o Confirmado) y elige la pestaña «Acciones»: ahí está el formulario «Cambiar vendedor».
2. En «Vendedor» elige a la persona. La lista trae al propietario y a quienes tienen asignado el salón del evento.
3. Escribe el «Motivo».
4. Toca «Cambiar vendedor».

**Al terminar ves:** el nuevo vendedor en la cabecera y «Vendedor cambiado» en el historial. La comisión de los abonos que ya se registraron conserva el vendedor con que se registró.
**Si algo sale mal:** «Ese vendedor ya tiene asignado el evento» significa que elegiste a quien ya lo tiene. «El evento ya no admite cambio de vendedor en este estado» significa que está Realizado, Cancelado o Vencido ([regla EVT-RN-20](../funciones/eventos-y-cotizaciones.md#reglas) y [regla EVT-RN-21](../funciones/eventos-y-cotizaciones.md#reglas)).

### Cotizar con importe libre o con descuento

**Para qué:** poner en la cotización un renglón que no está en el catálogo o rebajar el precio.
**Quién:** Administrador (en sus salones) y Propietario, sin tope de descuento.

1. Abre el evento y toca «Precio».
2. En «Tipo de línea» elige «Importe libre» o «Descuento».
3. Con «Importe libre», escribe la «Cantidad», la «Descripción» y el «Importe unitario», en ese orden.
4. Con «Descuento», escribe la «Descripción» (el motivo, es obligatoria) y el «Importe» en positivo, por ejemplo `500.00`. El sistema lo guarda como un renglón con importe negativo. No hay descuento en porcentaje.
5. Toca «Agregar línea».

**Al terminar ves:** la línea en la lista y el nuevo «Contratado:». Si es la primera línea positiva de un borrador, el evento pasa a Cotizado.
**Si algo sale mal:** el campo no deja escribir el signo menos; si un descuento llega con signo menos, dice «El descuento se escribe en positivo», y con cero, «El descuento debe ser mayor a cero». «El total contratado no puede quedar negativo» significa que el descuento es mayor que lo cotizado; un descuento solo, sin una línea positiva, no cotiza un borrador ([regla EVT-RN-10](../funciones/eventos-y-cotizaciones.md#reglas)). Una línea guardada no se edita: para cambiar un importe se quita la línea y se agrega otra (⚠ hallazgo H-25, [regla EVT-RN-17](../funciones/eventos-y-cotizaciones.md#reglas)).

### Cambiar el precio de un evento con abonos o confirmado

**Para qué:** corregir el precio después de que ya hay dinero cobrado o la reserva está confirmada.
**Quién:** Administrador (en sus salones) y Propietario. El vendedor aquí solo agrega paquetes y servicios del catálogo.

1. Abre el evento y toca «Precio».
2. Para agregar un paquete, un servicio, un importe libre o un descuento, llena la línea y toca «Agregar línea». No pide motivo; el descuento ya lleva su «Descripción».
3. Para quitar una línea, toca «Quitar». Se abre una ventana al centro, «Quitar» y el nombre de la línea, con el campo «Motivo del cambio». Escribe el motivo y toca «Quitar línea»; «No quitar» la cierra sin cambios.
4. En Starter, si guardas un precio menor que el vigente, se abre la ventana «Bajar el precio» con el «Motivo del cambio»; escríbelo y toca «Guardar precio». Subir el precio no pide motivo.

**Al terminar ves:** el nuevo «Contratado:». Al quitar, el historial muestra «Línea quitada» con el motivo. Los abonos no se tocan: si lo contratado queda por debajo de lo cobrado, la diferencia es saldo a favor.
**Si algo sale mal:**

- «Escribe el motivo del cambio» dentro de la ventana significa que falta el motivo; la ventana no se cierra hasta que el cambio se guarda ([regla EVT-RN-13](../funciones/eventos-y-cotizaciones.md#reglas)).
- «Quitar esta línea dejaría el total contratado en negativo; quita antes el descuento» significa que primero hay que quitar el descuento ([regla EVT-RN-12](../funciones/eventos-y-cotizaciones.md#reglas)).
- «El evento ya no admite cambios de precio en este estado» significa que está Realizado, Cancelado o Vencido.
- Con el evento confirmado también puedes cambiar el «Tipo» en la pestaña «Datos»; el vendedor no ve ese campo ([regla EVT-RN-18](../funciones/eventos-y-cotizaciones.md#reglas)).

### Registrar un abono con fecha anterior

**Para qué:** anotar un abono que el cliente entregó en un día pasado.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento y toca «Pagos».
2. En «Registrar abono» escribe el «Importe» y elige el «Método», como en el [manual del vendedor](vendedor.md#registrar-un-abono).
3. En «Fecha efectiva» (está entre «Método» y «Referencia (opcional)»), elige el día en que se recibió el dinero. Si la dejas vacía, es hoy.
4. Si quieres, llena la «Referencia (opcional)» y la «Nota (opcional)».
5. Toca «Registrar abono».

**Al terminar ves:** el abono con «Pagado el …» y la fecha que elegiste y, en la misma línea, «Registrado el …» con el día en que lo capturaste.
**Si algo sale mal:** «La fecha efectiva no puede ser futura» significa que elegiste un día posterior a hoy ([regla PAG-RN-08](../funciones/pagos-y-saldo.md#reglas)).

### Cobrar el cargo de un evento cancelado

**Para qué:** recibir el cargo por cancelación que fijaste al cancelar.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento Cancelado y toca «Pagos». El «Pendiente» de la cabecera es lo que falta del cargo.
2. Usa «Registrar abono» como siempre.

**Al terminar ves:** el abono en la lista y el pendiente más bajo. El abono no cambia el estado del evento.
**Si algo sale mal:** «El abono no puede pasar del cargo pendiente ($…)» significa que el importe es mayor al cargo que falta ([regla PAG-RN-02](../funciones/pagos-y-saldo.md#reglas) y [regla PAG-RN-17](../funciones/pagos-y-saldo.md#reglas)).

### Anular un abono

**Para qué:** corregir un abono que se capturó mal: se escribió de más, se puso en el evento equivocado o el dinero no llegó.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento y toca «Pagos».
2. Debajo del abono, toca «Anular abono» (el botón rojo con un basurero, junto a «Devolución parcial»).
3. Se abre una ventana al centro de la pantalla, con el fondo atenuado. Lee el resumen: el abono queda tachado en la lista, el cobrado baja y el estado del evento no cambia.
4. Escribe el «Motivo de la anulación» (de 3 a 500 caracteres).
5. Toca «Confirmar anulación». Si cambias de idea, toca «No anular», toca el fondo o pulsa Esc.

**Al terminar ves:** un aviso al centro que dice «Abono anulado» y se va solo, y el abono tachado con «Anulado el … · Motivo: …». Su recibo no desaparece: dice «Recibo de pago anulado el … · R-…». Si la anulación deja un confirmado por debajo del anticipo, la cabecera avisa «Confirmado sin anticipo completo: faltan $… para el anticipo mínimo.» y tú decides qué hacer; el evento no cambia de estado solo.
**Si algo sale mal:** «Este abono tiene devoluciones vigentes; anúlalas antes de anular el abono» significa que primero se anula la devolución (ver «Anular una devolución»). «Este abono ya está anulado» significa que ya se hizo ([regla PAG-RN-20](../funciones/pagos-y-saldo.md#reglas) y [regla PAG-RN-22](../funciones/pagos-y-saldo.md#reglas)).

### Devolver dinero de un abono

**Para qué:** regresar al cliente dinero real, por ejemplo después de cancelar o para devolver un saldo a favor.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento y toca «Pagos».
2. Debajo del abono, toca «Devolución parcial». En el teléfono se abre como una hoja desde abajo; en la computadora, como una ventana flotante junto al botón. Ves «Disponible para devolver: $…».
3. Escribe el «Importe a devolver».
4. Elige el «Método de la devolución»: Efectivo, Transferencia o Depósito u otro.
5. Si fue otro día, elige la «Fecha efectiva de la devolución»; vacía es hoy.
6. Escribe el «Motivo de la devolución» (de 3 a 500 caracteres).
7. Toca «Confirmar devolución». Si cambias de idea, toca «No devolver».

**Al terminar ves:** debajo del abono, «Devuelto … · $… · motivo». El abono sigue vigente y «Cobrado» baja lo devuelto. El estado del evento no cambia.
**Si algo sale mal:** «La devolución no puede pasar del disponible del abono ($…)» significa que pides más de lo que queda en ese abono. «No se puede devolver un abono anulado» y «Este evento no tiene abonos que devolver en su estado actual» explican por qué no se puede ([regla PAG-RN-21](../funciones/pagos-y-saldo.md#reglas)). Un saldo a favor no se devuelve solo: se devuelve con esta tarea ([regla PAG-RN-15](../funciones/pagos-y-saldo.md#reglas)).

### Anular una devolución

**Para qué:** corregir una devolución que se registró pero el dinero no salió.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento y toca «Pagos».
2. Debajo de la devolución, toca «Anular devolución de $…». Se abre una ventana al centro de la pantalla, con el fondo atenuado.
3. Escribe el «Motivo para anular la devolución».
4. Toca «Confirmar anulación de la devolución». Si cambias de idea, toca «No anular», toca el fondo o pulsa Esc.

**Al terminar ves:** la devolución tachada con «Devolución anulada el … · Motivo: …» y el cobrado vuelve a subir.
**Si algo sale mal:** «Esta devolución ya está anulada» significa que ya se hizo ([regla PAG-RN-23](../funciones/pagos-y-saldo.md#reglas)).

### Decidir un apartado vencido con abono

**Para qué:** resolver una reserva cuyo plazo se cumplió pero que ya tiene dinero cobrado. El sistema no la libera: la fecha sigue ocupada hasta que decidas.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento. La cabecera dice «Apartado vencido con abono: decide un administrador.» y ya no dice «Apartado vence:». Si el dinero está en un abono «En revisión», primero acéptalo o recházalo en Cobros (PAG-RN-35).
2. Elige una de estas tres salidas:
   - Si el cliente va a continuar, usa «Extender apartado» (con «Registrar abono ahora» si deja otro abono). Ver «Extender un apartado».
   - Si decides asegurar la fecha, usa «Confirmar sin anticipo».
   - Si el cliente ya no va a continuar, usa «Cancelar evento» y luego «Devolución parcial» en cada abono que haya que regresar (ver «Devolver dinero de un abono»).

**Al terminar ves:** el aviso desaparece cuando el evento deja de estar en ese caso.
**Si algo sale mal:** si intentas registrar un abono suelto en un apartado vencido, ves «El apartado venció. Usa «Extender apartado» con «Registrar abono ahora».» ([regla PAG-RN-04](../funciones/pagos-y-saldo.md#reglas) y [regla CAL-RN-11](../funciones/calendario-y-disponibilidad.md#reglas)). ⚠ Este aviso solo se ve al abrir el evento: no hay lista de pendientes en Inicio ni aviso al vendedor, salvo el apartado vencido con dinero solo en revisión, que Inicio sí lista (hallazgo H-23). Si todos los abonos se anulan o se devuelven, el apartado vuelve a vencer solo (hallazgo H-22).

### Entender el aviso de comisión

**Para qué:** saber qué significa el aviso que a veces aparece en la cabecera de un evento.
**Quién:** Administrador (en sus salones) y Propietario. El vendedor no lo ve.

1. Abre el evento y mira la cabecera, debajo de las cifras.
2. Si baja el precio de un evento y lo contratado queda por debajo de lo que ya se había comisionado, aparece: «Comisión sobre la base: el contratado bajó de lo ya comisionado. Se ajusta con un asiento manual (comisiones, V6).».

**Al terminar ves:** solo el aviso hasta que registres un ajuste manual.
**Si algo sale mal:** el aviso no es un error. En la pestaña **Acciones** del evento, «Ajustar comisión» corrige el saldo con motivo ([regla COM-RN-09](../funciones/comisiones.md#reglas) y [COM-RN-11](../funciones/comisiones.md#reglas)).

### Archivar un cliente

**Para qué:** sacar de las listas a un cliente que ya no se usa, sin perder su historial.
**Quién:** Administrador y Propietario. El vendedor no ve el botón.

1. Abre la ficha del cliente.
2. Toca «Archivar». Se abre una ventana al centro de la pantalla, con el fondo atenuado, que pregunta «¿Archivar a …?». Confirma con «Sí, archivar»; para volver, toca «No, conservar», toca el fondo o pulsa Esc. No pide motivo.

**Al terminar ves:** el cliente sale de la lista, de las búsquedas y de los avisos de teléfono repetido. Sus eventos, abonos e historial se conservan.
**Si algo sale mal:** no hay botón para desarchivar. Piénsalo antes de tocar «Archivar» ([regla CLI-RN-08](../funciones/clientes.md#reglas)).

### Emitir una nueva versión del contrato

**Para qué:** sustituir el contrato vigente cuando cambió algo importante de la reserva, por ejemplo el precio.
**Quién:** Administrador (en sus salones) y Propietario.

1. Abre el evento Confirmado y toca «Documentos».
2. En la sección «Contrato», toca «Nueva versión». Se abre una ventana al centro de la pantalla, con el fondo atenuado.
3. Lee el aviso de la ventana: el contrato anterior queda sustituido; el nuevo tendrá folio nuevo y los dos se pueden descargar.
4. Escribe el «Motivo de la nueva versión» (de 3 a 500 caracteres).
5. Toca «Emitir nueva versión». Si cambias de idea, toca «No emitir», toca el fondo o pulsa Esc.

**Al terminar ves:** el aviso «Nueva versión emitida», el contrato nuevo en la tarjeta «Contrato vigente», con «Versión 2», y el anterior dentro de «Versiones anteriores» con «Sustituido por C-…».
**Si algo sale mal:** «Una nueva versión del contrato solo se emite con el evento confirmado» significa que el evento no está Confirmado; «Este evento aún no tiene contrato. Emítelo primero.» significa que primero se emite el contrato ([regla DCM-RN-08](../funciones/documentos.md#reglas)). Los documentos ya emitidos no cambian por sí solos: la nueva versión es la manera de reflejar el cambio ([regla DCM-RN-09](../funciones/documentos.md#reglas)).

### Devolver o retener una garantía de daños

1. Abre el evento y la pestaña «Pagos». Inicio avisa en «Garantías por devolver».
2. Toca «Devolver completa» o «Retener una parte» (con motivo) y elige el método de la devolución.
3. Si te equivocaste, usa «Anular resolución». Una garantía capturada por error se quita con «Anular».

Reglas: [PAG-RN-43 a PAG-RN-45](../funciones/pagos-y-saldo.md#reglas).

## Revisar abonos

### Revisar los abonos en Cobros

**Para qué:** aceptar o rechazar las transferencias y los depósitos que registró el equipo, mirando su comprobante.
**Quién:** Administrador (en sus salones) y Propietario ([permisos](../qa/permisos.md)).

1. Toca «Cobros» en la barra, o el aviso «Abonos por revisar» de Inicio (con un salón elegido, te lleva a Cobros en ese salón). Si tienes varios salones, usa el selector de salón de arriba.
2. Mira el comprobante grande y compáralo con el importe, el método, la fecha efectiva y la referencia. Toca «Abrir la imagen completa» o «Abrir el comprobante (PDF)» para verlo en un visor dentro de la aplicación (se cierra con «Cerrar»); con un PDF también puedes tocar «Descargar el PDF». Si ves «No se pudo cargar el comprobante», abre la imagen aparte o recarga la página.
3. Lee qué pasaría al aceptar: «Con este abono el apartado se confirma.» o «Aún faltan $… de anticipo.», y el saldo que quedaría.
4. Toca «Aceptar» y luego «Confirmar aceptación». O toca «Saltar» para dejarlo para después y ver el siguiente; sigues en la pestaña «Por revisar».

**Al terminar ves:** el siguiente abono, o «No hay abonos por revisar.». En el evento, el abono dice «Aceptado el … por …», «Cobrado» sube y, si llegó al anticipo, queda Confirmado. Se emite un recibo nuevo que dice «Aceptado»; el anterior queda como versión anterior.
**Si algo sale mal:**

- «Ya fue revisado por …» significa que otra persona lo decidió antes ([regla PAG-RN-33](../funciones/pagos-y-saldo.md#reglas)). El aviso se queda arriba y la cola se actualiza sola: ese abono ya no aparece y sigues con el siguiente. Toca «Entendido» para quitar el aviso.
- Un aviso sobre el apartado vencido o el cargo pendiente, con «Aceptar» deshabilitado, significa que el abono ya no se puede aceptar; puedes rechazarlo con motivo ([regla CAJ-RN-16](../funciones/caja-gastos-cobros.md#reglas)).
- «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.» significa que se cortó la conexión; vuelve a tocar el botón, no se duplica nada.

### Rechazar un abono

**Para qué:** dejar sin efecto un abono cuyo comprobante no coincide.
**Quién:** Administrador (en sus salones) y Propietario.

1. En «Cobros», con el abono a la vista, toca «Rechazar».
2. Escribe el «Motivo del rechazo» (de 3 a 500 caracteres). No se imprime en el recibo.
3. Toca «Confirmar rechazo».

**Al terminar ves:** el siguiente abono. En el evento el abono queda «Rechazado el … · Motivo: …», sin efecto en lo cobrado ni en la comisión. Si ya no queda otro dinero y el apartado había vencido, vuelve a poder vencer ([regla PAG-RN-34](../funciones/pagos-y-saldo.md#reglas)).

## Disponibilidad

### Bloquear una fecha

**Para qué:** cerrar una fecha o un horario que no es una reserva, por ejemplo por mantenimiento.
**Quién:** Administrador (en sus salones) y Propietario.

1. En «Calendario», toca el día. Si el día está libre se abre «Nueva reserva»; si tiene más de un elemento o solo un bloqueo, se abre la hoja del día (un día con un solo evento abre ese evento, no la hoja). En cualquiera de las dos toca «Bloquear esta fecha».
2. Si tienes más de un salón, elige el «Salón».
3. Escribe el «Motivo» (de 3 a 200 caracteres).
4. Si el salón se renta por horario, llena el cuadro «Horario»: «Hora de inicio», «Hora de fin» y, si cruza la medianoche, «Termina al día siguiente (cruza la medianoche)». Si se renta por día, ves «Se bloquea el día completo.».
5. Toca «Bloquear fecha».

**Al terminar ves:** «Fecha bloqueada» y el aviso de que esa fecha queda bloqueada en el salón. En el calendario aparece como «Bloqueo» y nadie puede apartar encima.
**Si algo sale mal:**

- «<Salón> ya está ocupado el <fecha>» significa que ya hay una reserva o un bloqueo ahí ([regla CAL-RN-20](../funciones/calendario-y-disponibilidad.md#reglas)).
- Un apartado que ya venció pero que el sistema aún no liberó sigue chocando con el bloqueo hasta que se libere solo ([regla CAL-RN-22](../funciones/calendario-y-disponibilidad.md#reglas)).
- «Ningún salón admite bloqueos desde la app todavía.» significa que tus salones se rentan por turnos ([regla CAL-RN-24](../funciones/calendario-y-disponibilidad.md#reglas), ⚠ hallazgo H-15).

### Quitar un bloqueo

**Para qué:** liberar una fecha que bloqueaste.
**Quién:** Administrador (en sus salones) y Propietario.

1. En «Calendario», toca el día bloqueado para abrir la hoja del día.
2. Junto al bloqueo, toca «Quitar bloqueo».
3. Se abre una ventana al centro de la pantalla, con el fondo atenuado. Lee la pregunta «¿Quitar este bloqueo?» y el resumen, que termina con «La fecha queda libre para apartar.».
4. Toca «Sí, quitar bloqueo». Si cambias de idea, toca «No, conservar», toca el fondo o pulsa Esc; la hoja del día sigue abierta.

**Al terminar ves:** la hoja del día sin el bloqueo. Queda constancia de quién y cuándo lo quitó. No se toca ninguna reserva.
**Si algo sale mal:** «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.» significa que se cortó la conexión; repite el paso 4 ([regla CAL-RN-21](../funciones/calendario-y-disponibilidad.md#reglas)).

## Caja, gastos y comisiones

**Para qué:** cuadrar el día, registrar gastos de tu salón o de un evento y revisar comisiones generadas (sin pagar).
**Quién:** Administrador, solo en los salones que te asignaron.

1. **Cobros**: «Movimientos» (el mes de los eventos de tus salones: lo cobrado de esos eventos, sin importar cuándo se pagó cada abono, con sus gastos y la comisión generada), «Por día» (la caja real) y «Por revisar». En «Movimientos» ves los 5 movimientos más recientes y «Ver todos» abre el resto por día; un anticipo de un evento de otro mes se ve aparte, en «Dinero de otros meses (liquidez)». Registras gastos de **salón** (no «General») y anulas abonos o gastos. No ves gastos generales ni pagos de comisión en la lista.
2. En el **evento**, pestaña Pagos: gastos del evento, cada uno con su nota y un botón «Anular gasto» (pide el motivo; un gasto guardado no se edita); pestaña Acciones: «Ajustar comisión» con motivo.
3. **Comisiones** (Más): por cada vendedor ves lo generado este mes en tus salones y sus asientos; no hay saldo global ni botón «Pagar».
4. En **Inicio** ves «Cobrado de eventos del mes» (lo cobrado de los eventos de ese mes, sin importar cuándo se pagó cada abono), «Resultado del mes», «Pendiente a 30 días» y los pendientes de tu alcance.

Detalle: [Caja, gastos y cobros](../funciones/caja-gastos-cobros.md) · [Comisiones](../funciones/comisiones.md).

## Ver reportes y exportar

**Para qué:** comparar un mes de tus salones y bajar cada cifra a una hoja de cálculo.
**Quién:** Administrador, solo en los salones que te asignaron ([permisos](../qa/permisos.md)).

1. En Calendario, Clientes o un evento, toca «Más» y luego «Reportes».
2. La pantalla abre en el mes en curso. Toca «Mes anterior» o «Mes siguiente», o elige el mes en el selector, para cambiar de mes. El salón es el del selector de arriba.
3. Lee los siete bloques y toca «Exportar CSV». En «Flujo de caja», «Exportar movimientos» baja además cada movimiento.
4. Aunque elijas «Todos», no ves gastos generales ni pagos de comisión: solo entran tus salones.

**Al terminar ves:** el archivo se descarga y Excel en español lo abre por columnas. No trae salones que no te asignaron.
**Si algo sale mal:** escribir `/reportes` de un salón que no es tuyo no amplía lo que ves. Sin permiso la página no existe ([regla REP-RN-06](../funciones/panel-y-reportes.md#reglas) y [regla REP-RN-10](../funciones/panel-y-reportes.md#reglas)).
