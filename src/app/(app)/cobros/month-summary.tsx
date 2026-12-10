import { formatMoney } from '@/lib/money'
import type { MonthLens } from '@/modules/reports/domain/lens'

function minus(cents: bigint): string {
  return cents === 0n ? formatMoney(0n) : `−${formatMoney(cents)}`
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </li>
  )
}

/** Resumen del mes de eventos (D-33). Plus ve solo lo cobrado; Max suma gastos, comisión y resultado. */
export function MonthSummary({ title, lens }: { title: string; lens: MonthLens }) {
  const headline =
    lens.result !== null
      ? { label: 'Resultado del mes', value: lens.result }
      : { label: 'Cobrado de eventos del mes', value: lens.collected }
  return (
    <section className="grid min-w-0 gap-4 rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10">
      <div>
        <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{headline.label}</p>
        <p className="text-3xl font-semibold tracking-tight tabular-nums">
          {formatMoney(headline.value)}
        </p>
      </div>
      {lens.costs || lens.retained !== 0n ? (
        <ul className="grid gap-2 text-sm">
          <Line label="Cobrado de eventos del mes" value={formatMoney(lens.collected)} />
          {lens.retained !== 0n ? (
            <Line label="Garantías retenidas" value={formatMoney(lens.retained)} />
          ) : null}
          {lens.costs ? (
            <>
              <Line
                label="Gastos del mes"
                value={minus(lens.costs.eventExpenses + lens.costs.looseExpenses)}
              />
              <Line label="Comisión generada" value={minus(lens.costs.commission)} />
            </>
          ) : null}
        </ul>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Cuenta por fecha del evento; la caja real está en Por día.
      </p>
    </section>
  )
}
