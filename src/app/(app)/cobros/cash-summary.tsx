import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { formatMoney } from '@/lib/money'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'

type Totals = {
  inflows: bigint
  outflows: bigint
  net: bigint
  byMethod: Record<'CASH' | 'TRANSFER' | 'OTHER', { net: bigint }>
}

export function CashSummary({
  title,
  totals,
  footnote,
}: {
  title: string
  totals: Totals
  footnote?: string | undefined
}) {
  return (
    <section className="grid min-w-0 gap-4 rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10">
      <div>
        <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">Neto</p>
        <p className="text-3xl font-semibold tracking-tight tabular-nums">
          {formatMoney(totals.net)}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-card bg-success/10 p-3">
          <p className="flex items-center gap-1.5 text-sm text-success">
            <ArrowDownLeft className="size-4" aria-hidden="true" />
            Entradas
          </p>
          <p className="mt-1 text-lg font-semibold text-success tabular-nums">
            {formatMoney(totals.inflows)}
          </p>
        </div>
        <div className="rounded-card bg-[color-mix(in_oklab,var(--danger)_12%,transparent)] p-3">
          <p className="flex items-center gap-1.5 text-sm text-[var(--danger)]">
            <ArrowUpRight className="size-4" aria-hidden="true" />
            Salidas
          </p>
          <p className="mt-1 text-lg font-semibold text-[var(--danger)] tabular-nums">
            {formatMoney(totals.outflows)}
          </p>
        </div>
      </div>
      <ul className="grid gap-2 text-sm">
        {(['CASH', 'TRANSFER', 'OTHER'] as const).map((method) => (
          <li key={method} className="flex items-baseline justify-between gap-3">
            <span className="text-muted-foreground">{PAYMENT_METHOD_LABEL[method]}</span>
            <span className="font-medium tabular-nums">
              {formatMoney(totals.byMethod[method].net)}
            </span>
          </li>
        ))}
      </ul>
      {footnote ? <p className="text-sm font-medium">{footnote}</p> : null}
    </section>
  )
}
