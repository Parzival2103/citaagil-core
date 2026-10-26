export const REPORT_COPY = {
  flujo: 'Dinero que entró y salió en el mes, por la fecha de cada movimiento, en total y por método.',
  flujoNeto: 'Lo que entró menos lo que salió en el mes, con los mismos movimientos.',
  venta: 'Lo contratado de eventos confirmados o realizados cuya fecha cae en el mes.',
  vendedores: 'Esa misma venta, agrupada por el vendedor que el evento tiene ahora.',
  resultado: 'Lo cobrado del evento, menos sus gastos, menos la comisión generada.',
  ocupacion: 'Fechas con un evento confirmado o realizado, entre los días del mes que se podían vender.',
  pendiente: 'Lo que falta cobrar de apartados y confirmados desde hoy, a 7 y a 30 días.',
} as const

export const EMPTY_COPY = {
  venta: 'Sin eventos contratados en este mes',
  vendedores: 'Sin ventas de vendedores en este mes',
  resultado: 'Sin resultado operativo en este mes',
  pendiente: 'Sin eventos con saldo en los próximos 30 días',
  sinSalones: 'Sin salones asignados',
  sinDias: 'Sin días vendibles',
} as const
