import Link from 'next/link'
import { Check } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import type { ChecklistRow } from '@/modules/onboarding/links'
import { cn } from 'cn'

export function OnboardingChecklist({ rows }: { rows: ChecklistRow[] }) {
  return (
    <ul className="divide-y divide-border">
      {rows.map((row) => (
        <li key={row.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
          <span
            aria-hidden="true"
            className={cn(
              'grid size-6 shrink-0 place-items-center rounded-full ring-2',
              row.done ? 'text-success ring-success' : 'ring-border',
            )}
          >
            {row.done ? <Check className="size-4" /> : null}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn('block text-sm font-medium', row.done && 'text-muted-foreground')}>
              {row.label}
            </span>
            <span className="block text-xs text-muted-foreground">
              {row.done ? 'Hecho' : (row.hint ?? 'Pendiente')}
            </span>
          </span>
          {!row.done && row.href ? (
            <Link href={row.href} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              {row.cta}
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
