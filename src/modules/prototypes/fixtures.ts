export type ProtoStatus = 'apartado' | 'confirmado' | 'realizado' | 'bloqueo'

export type ProtoEvent = {
  id: string
  date: string
  start: string
  end: string
  venue: 'lago' | 'roble'
  status: ProtoStatus
  title: string
  client: string
  seller: string
  contracted: bigint
  guests: number
  phone: string
  hold: string | null
}

export type ProtoPayment = {
  eventId: string
  date: string
  method: 'Efectivo' | 'Transferencia' | 'Otro'
  concept: string
  amount: bigint
  ref: string
  receipt: 'Recibo listo' | 'Generando…'
}

export const TODAY = '2026-10-12'
export const NOW = '2026-10-12T16:40'
export const EXPENSES_OCTOBER = 480000n

export const EVENTS: ProtoEvent[] = [
  {
    id: 'e1',
    date: '2026-10-03',
    start: '17:00',
    end: '23:00',
    venue: 'lago',
    status: 'realizado',
    title: 'Boda Quiroz / Salas',
    client: 'Lucía Quiroz y Andrés Salas',
    seller: 'Ana Ruiz',
    contracted: 15400000n,
    guests: 160,
    phone: '664 210 4488',
    hold: null,
  },
  {
    id: 'e2',
    date: '2026-10-14',
    start: '08:00',
    end: '14:00',
    venue: 'roble',
    status: 'bloqueo',
    title: 'Mantenimiento de piso',
    client: 'Mantenimiento de piso',
    seller: 'Administración',
    contracted: 0n,
    guests: 0,
    phone: '',
    hold: null,
  },
  {
    id: 'e3',
    date: '2026-10-18',
    start: '16:00',
    end: '23:00',
    venue: 'lago',
    status: 'confirmado',
    title: 'Boda Hernández de la Torre / García Beltrán',
    client: 'María del Carmen Hernández de la Torre y José Luis García Beltrán',
    seller: 'Luis Ortega',
    contracted: 18640000n,
    guests: 180,
    phone: '664 123 8841',
    hold: null,
  },
  {
    id: 'e4',
    date: '2026-10-18',
    start: '13:00',
    end: '17:00',
    venue: 'roble',
    status: 'apartado',
    title: 'Comida empresarial Vega',
    client: 'Vega Industrial, S.A. de C.V.',
    seller: 'Ana Ruiz',
    contracted: 4200000n,
    guests: 40,
    phone: '664 555 0198',
    hold: '2026-10-16T18:00',
  },
  {
    id: 'e5',
    date: '2026-10-24',
    start: '18:00',
    end: '01:00',
    venue: 'roble',
    status: 'apartado',
    title: 'XV años Sofía Rentería',
    client: 'Sofía Rentería López',
    seller: 'Luis Ortega',
    contracted: 9800000n,
    guests: 120,
    phone: '664 778 2201',
    hold: '2026-10-12T08:00',
  },
  {
    id: 'e6',
    date: '2026-10-25',
    start: '17:00',
    end: '00:00',
    venue: 'lago',
    status: 'confirmado',
    title: 'Boda Mendoza / Cruz',
    client: 'Familia Mendoza Cruz',
    seller: 'Ana Ruiz',
    contracted: 11650000n,
    guests: 140,
    phone: '664 300 1184',
    hold: null,
  },
  {
    id: 'e7',
    date: '2026-11-07',
    start: '16:00',
    end: '23:00',
    venue: 'lago',
    status: 'apartado',
    title: 'Boda Salinas / Peña',
    client: 'Elena Salinas y Marco Peña',
    seller: 'Luis Ortega',
    contracted: 13200000n,
    guests: 150,
    phone: '664 441 9077',
    hold: '2026-11-05T18:00',
  },
]

export const PAYMENTS: ProtoPayment[] = [
  {
    eventId: 'e1',
    date: '2026-09-02',
    method: 'Transferencia',
    concept: 'Anticipo',
    amount: 8000000n,
    ref: 'SPEI 77120',
    receipt: 'Recibo listo',
  },
  {
    eventId: 'e1',
    date: '2026-10-01',
    method: 'Efectivo',
    concept: 'Liquidación',
    amount: 7400000n,
    ref: 'caja 0991',
    receipt: 'Recibo listo',
  },
  {
    eventId: 'e3',
    date: '2026-09-12',
    method: 'Transferencia',
    concept: 'Anticipo',
    amount: 5000000n,
    ref: 'SPEI 884211',
    receipt: 'Recibo listo',
  },
  {
    eventId: 'e3',
    date: '2026-10-02',
    method: 'Efectivo',
    concept: 'Abono',
    amount: 3000000n,
    ref: 'caja 1044',
    receipt: 'Generando…',
  },
  {
    eventId: 'e6',
    date: '2026-10-08',
    method: 'Transferencia',
    concept: 'Anticipo',
    amount: 2000000n,
    ref: 'SPEI 890441',
    receipt: 'Generando…',
  },
  {
    eventId: 'e5',
    date: '2026-10-10',
    method: 'Efectivo',
    concept: 'Abono',
    amount: 1500000n,
    ref: 'caja 1102',
    receipt: 'Recibo listo',
  },
]
