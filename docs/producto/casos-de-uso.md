# Casos de uso: caja, gastos, comisiones y reportes

Situaciones reales de un salón y cómo las resuelve Cita Ágil. Sirven para explicar el producto con ejemplos, no como texto de venta. Las reglas exactas están en el [catálogo](../funciones/README.md): [Caja, gastos y cobros](../funciones/caja-gastos-cobros.md), [Comisiones](../funciones/comisiones.md) y [Panel y reportes](../funciones/panel-y-reportes.md).

**Etiqueta de esta página:** Disponible (V6b: caja, gastos y comisiones; V7: reportes). Los escenarios describen el plan Max. Plus tiene Cobros sin gastos y sin estos reportes. Starter no incluye Cobros, gastos, comisiones ni reportes. Los asientos de comisión se anotan igual en los tres planes; las pantallas son de Max.

Los personajes: **Laura**, dueña del salón (Propietario); **Miguel**, encargado de uno de los salones (Administrador); **Sofía**, vendedora (Vendedor).

## Saber cuánto dinero entró y salió

### Cuadrar la caja al final del día

**Quién:** Miguel, el encargado.

**La situación:** a las 9 de la noche Miguel cuenta el efectivo del cajón y quiere saber si cuadra con lo que se cobró y se gastó en el día.

**En Cita Ágil:** abre Cobros, elige el día y ve una tabla por forma de pago: efectivo, transferencia y depósito. Para cada una dice cuánto entró, cuánto salió y el neto. El neto en efectivo es lo que debería haber en el cajón. Debajo están los movimientos del día, uno por uno, con quién los registró.

**Lo que gana:** no suma a mano libretas ni recibos. Si no cuadra, ve de inmediato qué movimiento revisar.

### Ver cómo va el mes

**Quién:** Laura, la dueña.

**La situación:** Laura quiere saber cuánto dinero entró y salió este mes en todos sus salones, sin esperar al contador.

**En Cita Ágil:** en Cobros → Movimientos ve el mes de sus eventos con el resumen arriba: lo cobrado de esos eventos, sus gastos, la comisión generada y el resultado del mes. Ve los 5 movimientos más recientes y «Ver todos» abre el resto agrupado por día; cada abono y gasto dice la fecha de su evento. Un anticipo de un evento de otro mes no suma en el mes: se ve aparte, en «Dinero de otros meses (liquidez)». Lo que entró y salió cada día, separado por forma de pago, sigue en «Por día». En Inicio, dos tarjetas le dan el resumen: «Cobrado de eventos del mes» y «Resultado del mes».

**Lo que gana:** una sola cifra confiable, porque cada peso se cuenta una vez. Un anticipo no aparece dos veces, aunque se haya emitido su recibo y su contrato.

### Corregir un abono de otro mes sin mover el pasado

**Quién:** Miguel.

**La situación:** el 3 de noviembre Miguel descubre que un abono del 15 de octubre se capturó mal y lo anula.

**En Cita Ágil:** octubre queda igual. Noviembre muestra la anulación como una salida, con su fecha. El abono original sigue a la vista, marcado como anulado.

**Lo que gana:** los números de un mes ya revisado no cambian por sorpresa, y la corrección queda explicada.

### Una transferencia que se revisa días después

**Quién:** Sofía registra; Miguel revisa.

**La situación:** el 30 de octubre Sofía registra una transferencia con la foto del comprobante. Miguel la revisa y la acepta el 3 de noviembre.

**En Cita Ágil:** mientras está en revisión, no aparece en la caja ni cuenta como cobrado (Disponible desde V6a). Al aceptarla, aparece en octubre, el día en que se registró, y el detalle dice cuándo se capturó. Si Miguel la rechaza, nunca entra a la caja.

**Lo que gana:** la caja solo cuenta dinero que alguien verificó, y cada abono queda en el día en que el cliente pagó.

## Registrar los gastos

### Pagar al DJ de una boda

**Quién:** Miguel.

**La situación:** el sábado hubo una boda y Miguel le pagó en efectivo al DJ que contrató el salón.

**En Cita Ágil:** desde el evento, en la pestaña de pagos, toca «Registrar gasto». Escribe el importe, elige la categoría «Proveedores del evento», la forma de pago, el concepto y el nombre del proveedor. El gasto queda ligado a esa boda y aparece en la caja del día.

**Lo que gana:** sabe cuánto costó atender cada evento, no solo cuánto se cobró.

### Gastos del salón y gastos generales

**Quién:** Miguel y Laura.

**La situación:** Miguel paga la reparación del aire acondicionado de su salón. Laura paga la publicidad de toda la empresa.

**En Cita Ágil:** Miguel registra el gasto desde Cobros, para su salón, con la categoría «Mantenimiento». Laura registra el suyo como «General», porque no es de ningún salón. Miguel no ve los gastos generales: son solo de la dueña.

**Lo que gana:** cada salón ve sus propios números, y lo de toda la empresa queda en manos de la dueña.

### Corregir un gasto mal capturado

**Quién:** Miguel.

**La situación:** Miguel capturó $1,500 en lugar de $150.

**En Cita Ágil:** un gasto no se edita ni se borra: lo anula con un motivo y registra el correcto. La anulación aparece en la caja como una entrada, con su fecha.

**Lo que gana:** nada desaparece sin dejar rastro. Si alguien pregunta, se ve qué pasó y por qué.

## Pagar comisiones a los vendedores

### La vendedora revisa lo que le toca

**Quién:** Sofía.

**La situación:** Sofía quiere saber cuánto lleva ganado de comisión y qué le falta por cobrar.

**En Cita Ágil:** en «Más», abre «Mis comisiones». Ve lo disponible, lo que está por liberar hasta el día de cada evento, la comisión de cada evento (lo que generó cada abono, anulación o devolución) y los pagos que ya recibió.

**Lo que gana:** no tiene que llevar su propia cuenta ni preguntarle a la dueña. Las cuentas claras evitan discusiones.

### La dueña paga la comisión

**Quién:** Laura.

**La situación:** es quincena y Laura le paga a Sofía parte de lo que tiene acumulado.

**En Cita Ágil:** en Comisiones ve lo disponible de cada vendedor (de eventos que ya ocurrieron). Abre el de Sofía, toca «Pagar», escribe el importe (puede ser menos que lo disponible), la forma de pago y la fecha. Lo disponible baja y el pago aparece en la caja como una salida. Si se equivoca, anula el pago con un motivo y el saldo vuelve.

**Lo que gana:** nunca paga de más, porque el sistema no deja pagar más que el saldo, ni dos veces el mismo pago aunque se toque el botón otra vez.

### Un descuento después de que ya se pagó la comisión

**Quién:** Miguel.

**La situación:** después de que Sofía ya comisionó un evento, el cliente negoció un descuento y el precio bajó. El evento avisa que se comisionó más de lo contratado.

**En Cita Ágil:** desde el evento, Miguel toca «Ajustar comisión», escribe el importe a restar y el motivo. El ajuste queda en la cuenta de Sofía con su explicación. Si ya se le había pagado, su saldo puede quedar en negativo y se compensa con las siguientes ventas.

**Lo que gana:** la comisión siempre corresponde a lo que de verdad se vendió, sin borrar nada de lo anterior.

### Dar de alta a un vendedor nuevo

**Quién:** Laura.

**La situación:** entra un vendedor nuevo al equipo.

**En Cita Ágil:** al darlo de alta en Equipo, nace con 10 % de comisión. Laura puede cambiar ese porcentaje para cada persona. El cambio aplica a los eventos que se le asignen después, no a los que ya tenía.

**Lo que gana:** las reglas del juego quedan fijas para cada venta.

## De un vistazo en Inicio

**Quién:** Laura y Miguel.

**En Cita Ágil:** al entrar ven las tarjetas «Cobrado de eventos del mes», «Resultado del mes» y «Pendiente a 30 días». Esa última muestra solo el importe a 30 días y abre Reportes, donde están «A 7 días» y «A 30 días». También ven una lista de pendientes: abonos por revisar, eventos con comisión por encima de lo contratado, mensajes de WhatsApp de los que no se sabe si llegaron, el apartado vencido que ya tiene dinero, el confirmado que no cubre el anticipo y el documento que no se pudo generar. Cada pendiente lleva a donde se resuelve. Las reglas están en [Panel y reportes](../funciones/panel-y-reportes.md).

## Reportes del mes

**Quién:** Laura y Miguel. Sofía no entra a esta pantalla.

**En Cita Ágil:** en Más, «Reportes» abre el mes en curso. Con «Mes anterior» y «Mes siguiente» comparan octubre: lo que entró y salió, separado en efectivo, transferencia y depósito. Un evento de noviembre que se abonó en octubre aparece en el flujo de caja de octubre y en la venta contratada de noviembre. La venta del mes suma lo contratado de los eventos confirmados o ya realizados; si el evento cambia de vendedor, la venta pasa al vendedor nuevo y la comisión ya anotada se queda en el evento. El resultado de cada evento es lo que el cliente ha pagado, menos lo gastado en ese evento, menos la comisión anotada: no incluye la renta del local ni el pago que ya se le hizo al vendedor, y debajo se ve el resultado del mes, el mismo que muestran Inicio y Cobros. La ocupación dice cuántos días tuvieron un evento confirmado o realizado y cuántos se podían vender. Miguel ve solo sus salones: no ve los gastos generales ni los pagos de comisión. Cada bloque se exporta; el de movimientos trae también el día en que se capturó, para distinguir un registro de hoy con fecha del mes pasado. «Ventas por vendedor» está aquí, no en Inicio.

**Lo que gana:** las cifras de Inicio y de Reportes coinciden, porque usan la misma definición. El detalle está en [Panel y reportes](../funciones/panel-y-reportes.md).

## Lo que todavía no hace

- No hay cierre de caja con apertura, conteo y bloqueo del día: llega en una versión posterior.
- No hay gráficas ni un panel propio para el vendedor.
- La lista de pasos para arrancar la instalación sigue En el plan.
- Los gastos no llevan foto del ticket.
- La tasa de comisión de un evento no se cambia a mano: se fija al asignar al vendedor.
- El vendedor no ve la caja del salón, solo sus propias comisiones y el estado de sus abonos en cada evento.

Más límites en [Lo que no hace](lo-que-no-hace.md).
