# Manual del vendedor

> Estado: Disponible (V0–V7); panel propio en Inicio: sin definir (H-37) · Revisado: 2026-11-26 contra `55ef2c8` · Fuente: spec §4.3, §7.2, `qa/permisos.md`, pantallas de Clientes, Calendario, Citas, Comisiones y evento

Esta página es para quien atiende a los interesados en rentar un salón: los registra, les arma el precio, aparta su fecha, recibe sus abonos y agenda sus propias citas. Antes de empezar, lee [Cómo entrar](README.md#cómo-entrar) y [Qué ves según tu rol](README.md#qué-ves-según-tu-rol). Solo trabajas en los salones que te asignó el propietario.

Los ejemplos usan datos inventados: el cliente «Ana Ejemplo», el teléfono `5500000000` y el «Salón Jardín Demo». Cambia esos datos por los reales.

Lo que no ves en tu pantalla no es para tu rol: lo hace un administrador. Al final de «Apartar y cobrar» está la lista de avisos que verás cuando algo le toque a él.

### Qué ves según el plan

El plan lo fija quien opera la instalación. Tú no lo cambias ([regla CFG-RN-20](../funciones/configuracion.md#reglas)).

- **Starter.** Clientes, Calendario y el evento con un solo precio, «Precio del evento», sin catálogo ni descuento. Los abonos no piden comprobante. No ves Citas, la pestaña Documentos, Cobros, Comisiones, Reportes ni Mensajes.
- **Plus.** Lo de Starter, más cotizar con el catálogo, la pestaña Documentos, tus citas y el comprobante en una transferencia o un depósito. Sigues sin Comisiones, Reportes, Mensajes y gastos.
- **Max.** Lo de Plus, más «Mis comisiones». Reportes, Mensajes y Cobros siguen siendo de un administrador o del propietario.

## Atender a un interesado

### Buscar un cliente

**Para qué:** encontrar a alguien que ya registraste, antes de crear un duplicado.
**Quién:** Vendedor, Administrador y Propietario ([permisos](../qa/permisos.md)). Los clientes son de toda la empresa, no de un salón.

1. En el menú, toca «Clientes».
2. En la caja «Buscar por nombre o teléfono», escribe una parte del nombre o del teléfono.
3. Toca «Buscar».
4. Toca el nombre del cliente para abrir su ficha.

**Al terminar ves:** hasta 50 clientes, ordenados por nombre, cada uno con su teléfono. En la ficha ves su nombre, teléfono, origen, notas y etapa. Los eventos de tus salones se listan; el de un compañero no se abre. En Pagos solo ves abonos de eventos que tienes asignados.
**Si algo sale mal:** «Sin clientes que coincidan.» significa que nadie tiene ese nombre o teléfono; revisa cómo lo escribiste o dalo de alta ([regla CLI-RN-03](../funciones/clientes.md#reglas)). En la ficha, «Sin eventos registrados» y «Sin pagos registrados» significan que no hay eventos ni abonos que puedas abrir ([regla CLI-RN-10](../funciones/clientes.md#reglas)).

### Dar de alta un cliente

**Para qué:** registrar a un interesado nuevo.
**Quién:** Vendedor, Administrador y Propietario.

1. En el menú, toca «Clientes».
2. Toca «Nuevo cliente». En el formulario, escribe el «Nombre».
3. Escribe el «Teléfono» de México. Puedes escribirlo con máscara, como `(664) 123-4567`, con lada (`52` o `+52`), con `01` o con `521`; siempre queda guardado en 10 dígitos, y al salir del campo se ve con máscara.
4. Si quieres, escribe el «Origen» (cómo llegó, por ejemplo una recomendación).
5. Toca «Crear cliente».

**Al terminar ves:** un aviso al centro de la pantalla, «Cliente creado.», que se va solo a los 4 segundos, y el formulario se vacía. La etapa inicial del cliente es Contactado.
**Si algo sale mal:**

- «Teléfono a 10 dígitos» significa que el teléfono no es un número de México a 10 dígitos; un `+1` o un número de otro largo se rechaza ([regla CLI-RN-01](../funciones/clientes.md#reglas)).
- «Ya existe un cliente con este teléfono:» aparece apenas completas un teléfono válido, con el nombre de quien ya lo tiene. Toca «Ver cliente existente» para abrirlo y no duplicarlo. Si de verdad es otra persona, toca «Crear uno nuevo de todos modos» y luego «Crear cliente» otra vez ([regla CLI-RN-04](../funciones/clientes.md#reglas)).

### Editar un cliente y su etapa

**Para qué:** los datos del cliente los corrige un administrador o el propietario.
**Quién:** el Vendedor no. Ves el nombre, el teléfono, el origen, las notas y la etapa, y no aparece «Editar». Si la dirección de guardar se llama igual, responde «No tienes permiso para esta acción» ([regla CLI-RN-05](../funciones/clientes.md#reglas)). La etapa sí puede cambiar sola cuando se cotiza, se abona o se cancela una reserva ([regla CLI-RN-07](../funciones/clientes.md#reglas)).

Los pasos para quien sí edita están en el [manual del administrador](administrador.md#editar-un-cliente-y-su-etapa).

### Ver el calendario

**Para qué:** saber qué fechas están libres, cuáles solo interesan a un cliente y cuáles están ocupadas.
**Quién:** Vendedor, Administrador y Propietario; tú ves solo tus salones.

Al entrar, Inicio te recibe con la fecha de hoy en una tarjeta y con el alcance: si tienes un solo salón, su nombre debajo del título; si tienes varios, el selector de arriba. Para ver el calendario:

1. En el menú, toca «Calendario». Abre en la vista «Mes» del mes actual.
2. Si tienes más de un salón, elige uno en el selector «Salón», o deja «Todos».
3. Mira los puntos de color de cada día. La leyenda dice qué significan: Apartado en rojo (eventos confirmados y realizados), Pendiente en amarillo (borradores, cotizaciones y apartados que aún no se confirman y, si tu plan incluye citas, tus citas no canceladas) y Bloqueo en negro. Un evento apartado sin confirmar sí ocupa la fecha aunque se vea en amarillo. Un día sin puntos está libre. Los días anteriores a hoy se ven atenuados. Para cambiar de mes usa las flechas «Mes anterior» y «Mes siguiente» o el selector de mes; «Hoy» regresa al mes actual.
4. Para ver la lista de lo que viene, toca «Agenda»: muestra los próximos 60 días. Toca «Mes» para volver.
5. Toca un día con un solo evento y se abre ese evento. Si el día tiene más de un evento o un bloqueo, se abre su hoja: ves cada cliente, su estado y el salón. Toca el nombre para abrir el evento.

**Al terminar ves:** el mes con los puntos y, si tocaste un día, su lista.
**Si algo sale mal:** «Sin eventos este día.» significa que ese día no tiene nada. «Sin eventos en los próximos 60 días» en la agenda significa que no hay eventos registrados en ese plazo ([regla CAL-RN-01](../funciones/calendario-y-disponibilidad.md#reglas) y [regla CAL-RN-04](../funciones/calendario-y-disponibilidad.md#reglas)). Un día pasado no abre una reserva nueva: al tocarlo ves su hoja, y «Nueva reserva» abre en hoy.

### Guardar una reserva como borrador

**Para qué:** anotar rápido a quién le interesa qué fecha, sin apartarla todavía.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. En «Calendario», toca el día que le interesa al cliente. Si el día está libre y no es anterior a hoy, se abre la hoja «Nueva reserva» de inmediato. Si ya tiene un solo evento, se abre ese evento: usa «Nueva reserva» de la cabecera. Si tiene más de un elemento, toca «Nueva reserva» en la hoja del día.
   Si el cliente ya existe, hay un camino más corto: abre su ficha, y en el formulario «Nueva reserva» elige la «Fecha de interés» y, si tienes más de un salón, el «Salón»; luego toca «Guardar y continuar» (abre la reserva) o «Guardar borrador». En ese caso no necesitas escribir nombre ni teléfono (pasos 2 a 5).
2. Escribe el «Nombre».
3. Escribe el «Teléfono» (con máscara, con `52`, `+52`, `01` o `521`; queda en 10 dígitos).
4. Revisa la «Fecha de interés» (hoy o un día posterior) y, si tienes más de un salón, elige el «Salón». Si ese salón ya tiene algo en esa fecha, no se guarda: elige otra.
5. Si aparece «Ya existe un cliente con este teléfono:», toca «Usar este cliente» para guardar la reserva con esa persona sin crear otra.
6. Toca «Guardar y continuar» para abrir la reserva de una vez, o «Guardar borrador» para dejarla anotada.

**Al terminar ves:** con «Guardar y continuar», la reserva abierta. Con «Guardar borrador», una ventana al centro que dice «Guardado como borrador» y «La fecha no está apartada.»: toca «Completar» para abrir la reserva y seguir, o la cruz (también sirve Esc o tocar fuera de la ventana) para volver al calendario. En el calendario el borrador aparece como «Pendiente».
**Si algo sale mal:**

- «Teléfono a 10 dígitos» significa que el teléfono no es un número de México a 10 dígitos (un `+1` o un largo distinto se rechaza).
- «Elige hoy o un día posterior» significa que la fecha de interés ya pasó.
- «Fecha inválida» significa que la fecha no existe en el calendario, por ejemplo el 31 de febrero.
- «<Salón> ya está ocupado el <fecha>. Elige otra fecha.» significa que ese salón ya tiene en esa fecha una reserva (Borrador, Cotizado, Apartado, Confirmado o Realizado) o un bloqueo. Lo que escribiste sigue en la hoja: cambia la «Fecha de interés» o el «Salón» y guarda de nuevo.
- «Este salón está fuera de tu alcance» significa que ese salón no es de los que tienes asignados.
- En la ficha, «No tienes salones asignados para crear una reserva.» significa que el propietario todavía no te asignó ninguno ([regla EVT-RN-03](../funciones/eventos-y-cotizaciones.md#reglas) y [regla CLI-RN-09](../funciones/clientes.md#reglas)).

### Abrir un evento

**Para qué:** ver una reserva completa: quién es el cliente, en qué estado está y cuánto se debe.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. Llega al evento desde la hoja de un día, desde la «Agenda» o desde la sección «Eventos» de la ficha de un cliente.
2. Arriba ves la fecha, el cliente, el salón, el vendedor y una insignia de estado: Borrador, Cotizado, Apartado, Confirmado, Realizado, Cancelado o Vencido.
3. Debajo ves cuatro cifras: «Contratado», «Cobrado», «Pendiente» y «Saldo a favor».
4. Cambia de pestaña con «Datos», «Precio», «Pagos», «Documentos» e «Historial». La pestaña «Documentos» existe en Plus y Max.
5. En un evento Realizado tuyo, «Datos» muestra además «Comentarios posteriores»: los lees, pero no escribes.

**Al terminar ves:** la cabecera y la pestaña «Datos».
**Si algo sale mal:** si te mandan la dirección de un evento de un salón que no tienes asignado, la página responde como si no existiera y no muestra nada del evento ([regla ACC-RN-04](../funciones/acceso-y-equipo.md#reglas)). Si necesitas ver ese evento, pide el cambio al propietario o a la persona responsable del sistema.

### Guardar asistentes y notas

**Para qué:** completar los datos de la reserva.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. Abre el evento y toca la pestaña «Datos».
2. Escribe los «Asistentes» y las «Notas». Si el evento es un borrador o una cotización, también puedes cambiar la «Fecha de interés», a un día en que el salón no tenga ya otra reserva ni un bloqueo. Si el evento no está confirmado, puedes escribir el «Tipo» (por ejemplo, boda).
3. Toca «Guardar datos».

**Al terminar ves:** un aviso al centro, «Datos guardados», que se va solo. Si escribes más «Asistentes» de los que caben en el salón, el formulario avisa «Este salón cabe N personas. Puedes guardar de todas formas.» y puedes guardar igual.
**Si algo sale mal:** «Elige hoy o un día posterior» aparece si cambias la «Fecha de interés» a un día que ya pasó; guardar asistentes o notas de un evento cuya fecha ya pasó sí se puede. «<Salón> ya está ocupado el <fecha>. Elige otra fecha.» aparece si cambias la «Fecha de interés» a un día en que ese salón ya tiene otra reserva (en cualquier estado) o un bloqueo: lo que escribiste sigue en el formulario y el evento conserva su fecha; elige otro día y toca «Guardar datos» otra vez. Con el evento Apartado o Confirmado ya no puedes cambiar la fecha aquí; eso lo hace un administrador con «Reprogramar» ([regla EVT-RN-18](../funciones/eventos-y-cotizaciones.md#reglas)). Con el evento confirmado no ves el campo «Tipo». ⚠ En un evento Realizado, Cancelado o Vencido la pestaña dice «Los datos se editan mientras el evento es borrador o cotización.», lo cual es incompleto (hallazgo H-26).

### Armar el precio

**Para qué:** cotizar la reserva con los paquetes y servicios del catálogo.
**Quién:** Vendedor, Administrador y Propietario, en sus salones. Tú cotizas solo con el catálogo.

1. Abre el evento y toca la pestaña «Precio».
2. En «Tipo de línea» elige «Paquete del catálogo» o «Servicio del catálogo».
3. Elige el «Paquete» o el «Servicio» (cada uno trae su precio) y escribe la «Cantidad».
4. Toca «Agregar línea». Repite para cada renglón.
5. Para quitar un renglón, toca «Quitar» junto a él. Se abre una ventana al centro que pregunta «¿Quitar esta línea?»: confirma con «Sí, quitar» o vuelve con «No, conservar», tocando el fondo o con Esc.

**Al terminar ves:** la línea con su importe y «Contratado:» con el total. La primera línea con importe mayor a cero pasa el evento de Borrador a Cotizado. Quitar una línea no la borra: queda anulada en el historial.
**Si algo sale mal:**

- «El catálogo aún no tiene precios.» significa que nadie ha cargado paquetes ni servicios todavía. Sin ellos no puedes cotizar; avisa a la persona responsable del sistema, porque ni el propietario tiene hoy una pantalla para cargarlos ([regla EVT-RN-08](../funciones/eventos-y-cotizaciones.md#reglas), hallazgo H-12).
- «El descuento excede el máximo permitido para tu rol» aparece si tu descuento pasa del tope que fijó el propietario (de fábrica, 5 % de lo cotizado, contando los descuentos que ya pusiste). Si necesitas más, pídelo a un administrador ([regla EVT-RN-11](../funciones/eventos-y-cotizaciones.md#reglas)).
- Al agregar una línea no ves la opción «Importe libre»: esa opción es solo del administrador y del propietario.
- «Solo un administrador puede quitar una línea de importe libre» y «Quitar esta línea dejaría un descuento mayor al que tu rol permite; pide ayuda a un administrador» significan que esa línea la quita un administrador ([regla EVT-RN-12](../funciones/eventos-y-cotizaciones.md#reglas)).
- Con abonos, la pestaña dice «Puedes agregar paquetes y servicios del catálogo. Quitar una línea la hace un administrador, con motivo.». Con el evento confirmado y sin abonos dice «Solo un administrador cambia el precio.» ([regla EVT-RN-14](../funciones/eventos-y-cotizaciones.md#reglas)).
- «El evento ya no admite cambios de precio en este estado» significa que el evento está Realizado, Cancelado o Vencido ([regla EVT-RN-13](../funciones/eventos-y-cotizaciones.md#reglas)).

### Ver el historial de un evento

**Para qué:** saber quién hizo qué y cuándo en una reserva.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. Abre el evento y toca la pestaña «Historial».

**Al terminar ves:** una lista con lo más reciente arriba: cada tarjeta trae el hecho (por ejemplo «Creado como borrador», «Línea agregada», «Abono registrado»), quién lo hizo y, si lo hubo, el «Motivo:».
**Si algo sale mal:** «Sin hechos registrados» significa que todavía no pasó nada que guardar ([regla EVT-RN-22](../funciones/eventos-y-cotizaciones.md#reglas)). ⚠ El diseño original reservaba la consulta de la auditoría al propietario; hoy el historial de cada evento lo ve quien puede abrir el evento (hallazgo H-39).

## Citas

### Agendar una cita

**Para qué:** concertar una visita al salón o una llamada con un cliente, en tu agenda.
**Quién:** Vendedor (solo como vendedor de la cita), Administrador y Propietario.

1. En la barra de abajo toca «Citas», o en Inicio abre «Ver citas». También puedes partir de la ficha del cliente con «Nueva cita».
2. Toca «Nueva cita».
3. Elige o da de alta al «Cliente» (nombre y «Teléfono»; el teléfono se escribe como en «Dar de alta un cliente» y queda en 10 dígitos).
4. En «Tipo» elige Visita o Llamada. Llena «Fecha» (hoy o un día posterior), «Hora» y «Duración (minutos)».
5. Si quieres, elige «Salón» (o deja «Sin salón»), «Fecha de interés» y «Notas». Tú no eliges otro «Vendedor»: la cita queda a tu nombre.
6. Toca «Agendar cita».

**Al terminar ves:** el detalle de la cita Programada. En Inicio aparece bajo «Próximas citas» si está cerca. Si no tienes teléfono en Equipo, la pantalla avisa «No recibirá avisos por WhatsApp: el vendedor no tiene teléfono registrado.» y la cita se crea igual.
**Si algo sale mal:** «Elige otra hora: el vendedor ya tiene una cita en ese horario.» significa que se encima con otra cita tuya; cambia la hora (tú no puedes encimar con motivo). «Teléfono a 10 dígitos» pide corregir el número, y «Elige hoy o un día posterior» pide una fecha de hoy en adelante ([regla CIT-RN-07](../funciones/citas.md#reglas) y [regla CIT-RN-08](../funciones/citas.md#reglas)).

### Ver las citas de un cliente

**Para qué:** ver las visitas y llamadas ya agendadas con esa persona.
**Quién:** Vendedor (solo las suyas), Administrador y Propietario (según su alcance).

1. Abre la ficha del cliente (ver «Buscar un cliente»).
2. Toca la pestaña «Citas».
3. Toca una fila para abrir el detalle, o «Nueva cita» para agendar otra con ese cliente ya puesto.

**Al terminar ves:** cada cita con fecha, hora, Visita o Llamada, salón o «Sin salón», y el estado (Programada, Realizada, No asistió, Cancelada). Si no hay ninguna: «Sin citas registradas».
**Si algo sale mal:** no ves citas de otros vendedores ni de salones fuera de tu alcance ([regla CIT-RN-15](../funciones/citas.md#reglas) y [regla CIT-RN-19](../funciones/citas.md#reglas)).

### Reprogramar o cerrar una cita tuya

**Para qué:** mover la hora, corregir datos, cancelar o cerrar una cita Programada que te toca a ti.
**Quién:** Vendedor (solo las suyas).

1. Abre la cita desde «Citas», desde Inicio o desde la ficha del cliente.
2. «Reprogramar» → «Guardar nueva hora»; «Editar datos» → «Guardar datos»; «Cancelar cita» → una ventana al centro pide el motivo y se confirma con «Sí, cancelar la cita».
3. Desde la hora de inicio: «Marcar realizada» o «No asistió»; una ventana al centro pide confirmar («Sí, marcar realizada» o «Sí, no asistió») porque no se puede deshacer. En ambas ventanas, «No cancelar» o «No, volver», el fondo o Esc te regresan sin cambiar nada.

**Al terminar ves:** la cita actualizada. No ves «Cambiar vendedor» ni la pantalla «Mensajes» (eso lo hace un administrador).
**Si algo sale mal:** si abres la dirección de una cita de otro vendedor, la página responde como si no existiera ([regla CIT-RN-15](../funciones/citas.md#reglas)).

## Apartar y cobrar

### Apartar una fecha

**Para qué:** reservar la fecha para un cliente por un plazo, de modo que nadie más la tome mientras decide.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. Abre el evento (un Borrador o un Cotizado) y toca la pestaña «Pagos». Toca «Registrar abono» y, en «Apartar la fecha», desmarca «Registrar abono ahora» si solo quieres apartar.
2. Si el salón se renta por día, ves «Se aparta el día completo.» y no tienes que escribir nada. Si se renta por horario, escribe la «Hora de inicio» y la «Hora de fin». Si el evento pasa de la medianoche, marca «Termina al día siguiente (cruza la medianoche)».
3. Toca «Apartar».

**Al terminar ves:** la insignia cambia a Apartado y la cabecera muestra «Apartado vence:» con la fecha y la hora límite. Si el salón se renta por horario, también dice «Ocupa el salón:» con el horario del evento, por ejemplo «sábado 28 de noviembre de 4 pm a 11 pm», o «… de 8 pm a 2 am del siguiente día» si pasa de la medianoche; en un salón de día completo ese aviso no aparece. El plazo normal es de 48 horas; si en ese plazo no entra un abono, la fecha se libera sola.
**Si algo sale mal:**

- «<Salón> ya está ocupado el <fecha>» significa que otra reserva o un bloqueo ocupa ese horario (en un salón «Por horario», con el montaje y la limpieza incluidos). Elige otra fecha u otro horario ([regla CAL-RN-08](../funciones/calendario-y-disponibilidad.md#reglas)).
- «Elige hoy o un día posterior» significa que la fecha del evento ya pasó; cambia la «Fecha de interés» en «Datos» si el evento es un borrador o una cotización; si ya está apartado, un administrador usa «Reprogramar» ([regla CAL-RN-05](../funciones/calendario-y-disponibilidad.md#reglas)).
- «Indica la hora de inicio y la hora de fin», «El fin debe ser posterior al inicio (mínimo 15 min)» y «La ocupación no puede exceder 7 días» te dicen qué corregir del horario ([regla CAL-RN-07](../funciones/calendario-y-disponibilidad.md#reglas)).
- «Este salón todavía no admite apartados desde la app.» significa que ese salón se renta por turnos, que aún no se pueden apartar desde la aplicación ([regla CAL-RN-24](../funciones/calendario-y-disponibilidad.md#reglas), hallazgo H-15).

### Apartar y abonar

**Para qué:** apartar la fecha y recibir el abono del cliente en un solo paso. Si el abono llega al anticipo mínimo, la reserva queda Confirmada de una vez.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. Abre el evento, toca «Pagos» y el botón «Registrar abono»: la casilla «Registrar abono ahora» ya viene marcada.
2. Llena el horario si hace falta (ver «Apartar una fecha»).
3. La casilla «Registrar abono ahora» ya está marcada y aparece el cuadro «Abono».
4. Escribe el «Importe» (por ejemplo `4500`; puedes usar hasta dos decimales).
5. Elige el «Método»: Efectivo, Transferencia o Depósito u otro. Con Transferencia o Depósito u otro el abono queda en revisión y el apartado no se confirma hasta que se acepte; aparece «Comprobante (imagen o PDF)» y se llena igual que en «Registrar un abono».
6. No hay campo de fecha: la pantalla dice «Fecha efectiva: hoy.», porque tú solo registras abonos de hoy.
7. Escribe, si quieres, la «Referencia (opcional)» y la «Nota (opcional)».
8. Toca «Apartar y abonar».

**Al terminar ves:** el evento Apartado, o Confirmado si el abono alcanzó el anticipo mínimo (hoy, el 20 % de lo contratado; en Starter no confirma solo), con el abono en la pestaña «Pagos» y, en Plus y Max, su recibo. Si el abono falla, tampoco queda apartada la fecha.
**Si algo sale mal:** los mensajes del importe son los mismos que en «Registrar un abono». Si el apartado falla por choque de fechas, ver «Apartar una fecha» ([regla CAL-RN-14](../funciones/calendario-y-disponibilidad.md#reglas) y [regla PAG-RN-03](../funciones/pagos-y-saldo.md#reglas)).

### Volver a apartar un apartado vencido

**Para qué:** recuperar una reserva cuyo plazo se cumplió sin abonos, si la fecha sigue libre.
**Quién:** Vendedor, Administrador y Propietario. Tú lo haces **sin abono**.

1. Abre el evento con la insignia Vencido, toca «Pagos» y el botón «Registrar abono»; busca «Re-apartar la fecha».
2. Llena el horario si hace falta.
3. Toca «Re-apartar».
4. Si el cliente quiere dejar abono, regístralo después con «Registrar un abono».

**Al terminar ves:** el evento otra vez Apartado, con un vencimiento nuevo.
**Si algo sale mal:** si la fecha ya la tomó otra reserva, ves el mismo aviso de «ya está ocupado» de «Apartar una fecha». No ves la casilla «Registrar abono ahora» al re-apartar: re-apartar con abono lo hace un administrador ([regla CAL-RN-19](../funciones/calendario-y-disponibilidad.md#reglas)).

### Registrar un abono

**Para qué:** anotar el dinero que entrega el cliente.
**Quién:** Vendedor, Administrador y Propietario, en sus salones. Tú registras abonos con la fecha de hoy.

1. Abre el evento, toca la pestaña «Pagos» y el botón «Registrar abono».
2. En el formulario escribe el «Importe» (por ejemplo `4500` o `4500.50`): el campo solo deja escribir dígitos y un punto con hasta 2 decimales.
3. Elige el «Método»: Efectivo, Transferencia o Depósito u otro.
4. En Plus y Max, con Transferencia o Depósito u otro aparece «Comprobante (imagen o PDF)»: tócalo y elige la foto o el PDF (hasta 25 MB; la imagen se reduce al guardarla). Espera a ver «Comprobante listo: <nombre>». Sin comprobante el botón no envía. En Starter ningún método pide comprobante: el abono queda cobrado al guardarse.
5. No hay campo de fecha: la pantalla dice «Fecha efectiva: hoy.», porque tú solo registras abonos de hoy.
6. Escribe, si quieres, la «Referencia (opcional)», por ejemplo el número de la transferencia, y la «Nota (opcional)».
7. En Plus y Max, antes de confirmar, mira la línea «Saldo después de este abono: pendiente $… · a favor $…». Si el abono alcanza el anticipo mínimo de un apartado, también dice «Con este abono el evento queda confirmado.». Con Transferencia o Depósito u otro dice en cambio «Este abono quedará «En revisión»: no cuenta como cobrado ni confirma el evento hasta que un administrador lo acepte.». En Starter no dice eso: no queda «En revisión» y no confirma solo.
8. Toca «Registrar abono».

**Al terminar ves:** un aviso al centro, «Abono registrado», que se va solo; el abono en la lista, con su fecha, importe, método y quién lo registró, y, en Plus y Max, su recibo («Recibo R-…»). La cabecera sube «Cobrado» y baja «Pendiente». Si alcanzó el anticipo, la insignia cambia a Confirmado (en Starter no cambia sola).
Si el abono llevó comprobante, aparece «En revisión · todavía no cuenta como cobrado», «Cobrado» no sube, el apartado no se confirma y la cabecera dice «En revisión: $…». Toca «Ver comprobante» para abrirlo en un visor dentro de la aplicación; toca «Cerrar» para volver. Cuando un administrador lo acepta aparece «Aceptado el … por …»; si lo rechaza, «Rechazado el … · Motivo: …» y puedes registrar otro abono con otro comprobante.
**Si algo sale mal:**

- «Escribe el importe», «Importe inválido» y «El importe debe ser mayor que cero» te dicen cómo corregir el importe ([regla PAG-RN-07](../funciones/pagos-y-saldo.md#reglas)).
- «Elige un método» aparece si falta el método ([regla PAG-RN-05](../funciones/pagos-y-saldo.md#reglas)).
- «Adjunta el comprobante del abono» significa que falta el comprobante ([regla PAG-RN-30](../funciones/pagos-y-saldo.md#reglas)).
- «El PDF no puede pasar de 5 MB» (un PDF pesa a lo más 5 MB; lo dice el servidor), «El comprobante no puede pasar de 25 MB», «Usa una imagen JPEG, PNG o WebP, o un PDF» y «El comprobante debe ser una imagen JPEG, PNG o WebP, o un PDF» te dicen qué archivo cambiar (las dos últimas son la misma idea; la segunda la dice el servidor y termina con «No se guardó nada.»); la foto de algunos teléfonos (HEIC) no sirve ([regla PAG-RN-30](../funciones/pagos-y-saldo.md#reglas)).
- «No se pudo leer la imagen. Prueba con otra foto o con un PDF. No se guardó nada.» significa que el archivo no es una imagen válida o pasa de 50 megapíxeles ([reglas PAG-RN-30 y PAG-RN-31](../funciones/pagos-y-saldo.md#reglas)).
- «Subiste muchos comprobantes seguidos. Vuelve a intentar en N minutos. No se guardó nada.» significa que subiste más de 20 en 10 minutos; espera lo que dice ([regla PAG-RN-38](../funciones/pagos-y-saldo.md#reglas)).
- «No se pudo subir el comprobante. Revisa tu conexión. No se guardó nada.» (o «La subida tardó demasiado. Inténtalo de nuevo. No se guardó nada.») significa que la subida se cortó; vuelve a elegir el archivo ([regla PAG-RN-31](../funciones/pagos-y-saldo.md#reglas)).
- «Aparta la fecha y registra el abono en el mismo paso.» significa que el evento es Borrador, Cotizado o Vencido: primero hay que apartar la fecha, con «Apartar y abonar» ([regla PAG-RN-01](../funciones/pagos-y-saldo.md#reglas)).
- «El apartado venció. Pide a un administrador que lo extienda junto con el abono.» significa que el plazo se cumplió pero hay dinero cobrado; lo resuelve un administrador ([regla PAG-RN-04](../funciones/pagos-y-saldo.md#reglas)).
- «Solo un administrador cobra el cargo de un evento cancelado.» significa que la reserva está Cancelada con un cargo pendiente ([regla PAG-RN-02](../funciones/pagos-y-saldo.md#reglas)).
- «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.» significa que se cortó la conexión. Vuelve a tocar el botón: no se duplica el abono ([regla PAG-RN-11](../funciones/pagos-y-saldo.md#reglas)).
- Los abonos no se editan ni se borran. Si capturaste mal, pídele a un administrador que lo anule.

### Recibir una garantía de daños

Plus y Max. Es dinero del cliente en custodia: no cuenta como abono.

1. Abre el evento y la pestaña «Pagos».
2. Si la entrega junto con un abono, marca «Incluye garantía de daños» y escribe su importe; si la entrega sola, toca «Recibir garantía».
3. Con transferencia o depósito adjunta el comprobante: quedará «En revisión».

Devolverla o retener una parte le toca a un administrador. Reglas: [PAG-RN-39 a PAG-RN-42](../funciones/pagos-y-saldo.md#reglas).

### Ver lo cobrado y lo que falta

**Para qué:** decirle al cliente cuánto lleva pagado y cuánto debe.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. Abre el evento. En la cabecera lee «Contratado» (la suma de las líneas de precio), «Cobrado» (abonos vigentes menos devoluciones), «Pendiente» (lo que falta) y «Saldo a favor» (lo que sobra si el cliente pagó de más).
2. Toca «Pagos» para ver cada abono, ordenado del más antiguo al más reciente.
3. Si el evento está Apartado o Confirmado y falta dinero, la cabecera dice «Liquidar antes del …» (14 días antes del evento) o «Liquidación vencida: era antes del …».

**Al terminar ves:** las cifras al día. Son solo un aviso: no bloquean abonos.
**Si algo sale mal:** «Todavía no hay abonos.» significa que no se ha registrado ninguno. «Confirmado sin anticipo completo: faltan $… para el anticipo mínimo.» y «Apartado vencido con abono: decide un administrador.» son avisos para el administrador: avísale ([regla PAG-RN-14](../funciones/pagos-y-saldo.md#reglas) y [regla PAG-RN-16](../funciones/pagos-y-saldo.md#reglas)).

### Cuando una acción le toca a un administrador

**Para qué:** entender por qué no ves ciertos botones y a quién pedirlos.
**Quién:** Vendedor.

No ves los botones de estas acciones, porque las hace un administrador o el propietario:

- extender un apartado, confirmar sin anticipo, reprogramar, marcar realizado y cancelar el evento;
- bloquear o desbloquear fechas;
- cambiar el vendedor de una reserva;
- anular un abono, devolver dinero y anular una devolución;
- registrar un abono con fecha anterior a hoy;
- archivar un cliente;
- escribir una línea de «Importe libre» o quitar líneas cuando ya hay abonos.

Tampoco ves las pantallas de Configuración. Si abres por dirección «Empresa», «Políticas», «Salones», «Catálogo» o «Equipo», ves «No tienes permiso para ver esto»; en «Apariencia» ves una página no encontrada ([regla CFG-RN-01](../funciones/configuracion.md#reglas)). Para corregir tu nombre, tu correo, tu teléfono o tu contraseña toca el icono de persona y elige **Perfil** ([regla ACC-RN-17](../funciones/acceso-y-equipo.md#reglas)).

**Al terminar ves:** el botón «Registrar abono» solo aparece cuando tu rol y el estado permiten abonar o apartar. Si no te toca ninguna acción, no lo ves; pide la acción a un administrador y dile el nombre del cliente y la fecha del evento.
**Si algo sale mal:** «Este salón está fuera de tu alcance» significa que intentaste una acción en un salón que no tienes asignado; pide al propietario que te asigne ese salón en Equipo ([regla ACC-RN-04](../funciones/acceso-y-equipo.md#reglas)). La lista completa de lo que puede y no puede cada rol está en la [matriz de permisos](../qa/permisos.md).

## Documentos

La pestaña «Documentos» del evento existe en Plus y Max. En Starter nadie la ve, y un documento ya emitido no se descarga ([regla DCM-RN-17](../funciones/documentos.md#reglas)).

### Ver, descargar y compartir un documento

**Para qué:** darle al cliente su recibo, su contrato o su estado de cuenta.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. Abre el evento. El recibo de cada abono aparece debajo del abono, en la pestaña «Pagos». Todos los documentos (contrato, estados de cuenta y recibos) aparecen en la pestaña «Documentos».
2. Espera a que el documento deje de decir «Generando…»: se actualiza solo.
3. Toca «Descargar» para abrir el PDF en otra pestaña, o «Compartir» para mandarlo desde tu celular.
4. Si tu celular no permite compartir archivos, el sistema descarga el PDF y abre WhatsApp con un texto breve y el chat del cliente; adjunta tú el archivo descargado.

**Al terminar ves:** el PDF, o la hoja de compartir de tu celular con el PDF adjunto.
**Si algo sale mal:**

- «El recibo tarda más de lo normal.» o «Un documento tarda más de lo normal.» significa que pasó más de un minuto; toca «Actualizar» ([regla DCM-RN-12](../funciones/documentos.md#reglas)).
- «No se pudo compartir. Usa Descargar.» significa que falló la hoja de compartir; descarga el PDF y envíalo tú ([regla DCM-RN-18](../funciones/documentos.md#reglas)).
- «Sin recibo» aparece en abonos muy anteriores, de antes de que existieran los recibos; no se pueden generar después ([regla DCM-RN-05](../funciones/documentos.md#reglas)).
- Si el abono se anuló, su recibo sigue disponible y dice «Recibo de pago anulado el … · R-…» ([regla DCM-RN-04](../funciones/documentos.md#reglas)).
- ⚠ «Compartir» abre la hoja de compartir del teléfono; el sistema no manda el PDF por su propia conexión de WhatsApp (hallazgo H-29).

### Reintentar un documento que no se generó

**Para qué:** pedir otra vez un PDF que falló.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. Abre el documento en «Documentos» (o el recibo en «Pagos»).
2. Si dice «No se pudo generar», toca «Reintentar».

**Al terminar ves:** «Generando…» y luego «Descargar» y «Compartir».
**Si algo sale mal:** «No se pudo reintentar. Revisa tu conexión.» significa que se cortó la conexión. Si sigue diciendo «No se pudo generar», avisa al responsable del sistema ([regla DCM-RN-14](../funciones/documentos.md#reglas)). «Se está regenerando» significa que el archivo se perdió y el sistema lo vuelve a crear con el mismo folio; no necesitas hacer nada ([regla DCM-RN-15](../funciones/documentos.md#reglas)).

### Emitir el contrato a mano

**Para qué:** sacar el contrato de una reserva confirmada cuando no salió solo. Normalmente se emite solo al confirmar.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. Abre el evento Confirmado o Realizado, y toca «Documentos».
2. En la sección «Contrato», toca «Emitir contrato».

**Al terminar ves:** la tarjeta «Contrato vigente» con su folio («Contrato C-…») y «Versión 1» y el estado «Generando…», y luego «Descargar» y «Compartir».
**Si algo sale mal:**

- «Sin contrato» con «El contrato se emite al confirmar el evento.» significa que el contrato sale solo al confirmar; espera a que se confirme.
- «El contrato se emite cuando el evento está confirmado o realizado» significa que el evento aún no está en esos estados.
- «Este evento ya tiene contrato. Para cambiarlo, emite una nueva versión.» significa que ya hay uno; la nueva versión la emite un administrador ([regla DCM-RN-06](../funciones/documentos.md#reglas) y [regla DCM-RN-07](../funciones/documentos.md#reglas)).
- ⚠ Para el contrato manual, el diseño original no limitaba los estados (hallazgo H-29).

### Generar un estado de cuenta

**Para qué:** darle al cliente un resumen de lo contratado, lo pagado y lo que falta.
**Quién:** Vendedor, Administrador y Propietario, en sus salones.

1. Abre el evento (cualquier estado menos Borrador) y toca «Documentos».
2. En la sección «Estados de cuenta», toca «Generar estado de cuenta».
3. Cuando termine de generarse, usa «Descargar» o «Compartir».

**Al terminar ves:** un estado de cuenta nuevo con folio propio (E-…), con las líneas de precio, los movimientos y los totales. Cada vez que lo generas sale uno nuevo con la información de ese momento.
**Si algo sale mal:** «Agrega el precio del evento antes de emitir el estado de cuenta» significa que la reserva todavía no tiene líneas de precio ([regla DCM-RN-10](../funciones/documentos.md#reglas)).

## Mis comisiones

**Para qué:** saber cuánto te corresponde por cobrar y qué pagos ya recibiste.
**Quién:** Vendedor.

1. En la barra de abajo toca «Comisiones» (en Max). La pantalla se llama «Mis comisiones»: «Disponible» (lo que ya se te puede pagar), «Por liberar» (lo de eventos que aún no ocurren), los asientos por evento y los pagos recibidos. Si un evento se cancela, su comisión no se paga.
2. No ves a otros vendedores ni puedes pagar comisiones.
3. **Cobros** no está en tu menú: el estado de tus abonos lo ves en cada evento. No registras gastos ni ves movimientos de caja.

Detalle: [Comisiones](../funciones/comisiones.md) · [Caja, gastos y cobros](../funciones/caja-gastos-cobros.md).

## Reportes

**Para qué:** saber que las cifras del mes y el archivo CSV no son de tu pantalla.
**Quién:** el Vendedor no tiene Reportes ([permisos](../qa/permisos.md)).

1. En la barra de abajo no aparece «Reportes». Tampoco hay un menú «Más».
2. En Inicio no ves «Cobrado de eventos del mes», «Resultado del mes», «Pendiente a 7 y 30 días» ni la sección «Pendientes».
3. Si escribes `/reportes` en la barra de direcciones, la página no existe.

**Al terminar ves:** tu Inicio de siempre, sin esas cifras ni esos avisos.
**Si algo sale mal:** no hay un aviso propio: la pantalla simplemente no está ([regla REP-RN-02](../funciones/panel-y-reportes.md#reglas), [regla REP-RN-04](../funciones/panel-y-reportes.md#reglas) y [regla REP-RN-10](../funciones/panel-y-reportes.md#reglas)).

## Próximamente

- Un panel propio en Inicio con tus cifras: sin definir (hallazgo H-37) ([Panel y reportes](../funciones/panel-y-reportes.md)). No es la pantalla Reportes de V7.

Los avisos de WhatsApp de tus citas salen solos si tienes teléfono en Equipo y Notificaciones está encendido; tú no ves la pantalla «Mensajes» (la revisa un administrador).
