import { formatMoney } from '../../money'
import { cn } from 'cn'

export function Amount({
  value,
  tone = 'default',
  className,
}: {
  value: string | bigint
  tone?: 'default' | 'muted' | 'danger'
  className?: string
}) {
  const amount = typeof value === 'bigint' ? value : BigInt(value)
  return (
    <span
      className={cn(
        'tabular-nums [overflow-wrap:anywhere]',
        tone === 'muted' && 'text-muted-foreground',
        tone === 'danger' && 'text-destructive',
        className,
      )}
    >
      {formatMoney(amount)}
    </span>
  )
}
