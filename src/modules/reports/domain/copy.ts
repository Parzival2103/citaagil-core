export const REPORT_COPY = {
  flujo:
    'Dinero que entró y salió en el mes, por la fecha de cada movimiento, en total y por método.',
  flujoNeto: 'Lo que entró menos lo que salió en el mes, con los mismos movimientos.',
  venta: 'Lo contratado de eventos confirmados o realizados cuya fecha cae en el mes.',
  vendedores: 'Esa misma venta, agrupada por el vendedor que el evento tiene ahora.',
  resultado: 'Lo cobrado del evento, menos sus gastos, menos la comisión generada.',
  ocupacion:
    'Fechas con un evento confirmado o realizado, entre los días del mes que se podían vender.',
  pendiente: 'Lo que falta cobrar de apartados y confirmados desde hoy, a 7 y a 30 días.',
} as const

export const EMPTY_COPY = {
  flujo: 'No hay movimientos en este periodo',
  flujoAyuda: 'Registra cobros, gastos u otros movimientos para ver el flujo de dinero.',
  flujoAccion: 'Registrar movimiento',
  venta: 'No hay eventos en este periodo',
  ventaAyuda:
    'Cuando registres eventos confirmados o realizados, aparecerá aquí el total de la venta contratada.',
  ventaAccion: 'Nuevo evento',
  vendedores: 'No hay ventas por vendedor',
  vendedoresAyuda: 'Asigna un vendedor a tus eventos para ver aquí el desglose por persona.',
  resultado: 'No hay resultado en este periodo',
  resultadoAyuda:
    'Cuando un evento del mes tenga cobros, gastos o comisión, verás aquí el resultado.',
  ocupacion: 'No hay eventos en este periodo',
  ocupacionAyuda: 'Registra eventos con fecha y salón para ver la ocupación de cada salón.',
  pendiente: 'No hay saldos pendientes',
  pendienteAyuda: 'Aún no hay pagos por cobrar en los próximos 30 días.',
  resumenFlujo: 'Sin movimientos todavía',
  resumenVenta: 'Sin eventos registrados',
  resumenResultado: 'Sin información aún',
  sinSalones: 'Sin salones asignados',
  sinDias: 'Sin días vendibles',
} as const
