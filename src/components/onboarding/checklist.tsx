import Link from 'next/link'
import { Check } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import type { ChecklistRow } from '@/modules/onboarding/links'
import { cn } from 'cn'

export function OnboardingChecklist({ rows }: { rows: ChecklistRow[] }) {
  return (
    <ul className="divide-y divide-border">
      {rows.map((row) => (
        <li key={row.id} className="flex min-h-16 items-center gap-3 px-4 py-3 md:px-6">
          {row.done ? (
            <span
              aria-hidden="true"
              className="grid size-7 shrink-0 place-items-center rounded-full bg-success text-background"
            >
              <Check className="size-4" />
            </span>
          ) : (
            <span
              aria-hidden="true"
              className="size-7 shrink-0 rounded-full border-2 border-border"
            />
          )}
          <span className="min-w-0 flex-1">
            <span className={cn('block text-sm font-medium', row.done && 'text-muted-foreground')}>
              {row.label}
            </span>
            <span className="block text-xs text-muted-foreground">
              {row.done ? 'Hecho' : (row.hint ?? 'Pendiente')}
            </span>
          </span>
          {!row.done && row.href ? (
            <Link
              href={row.href}
              className={cn(
                buttonVariants({ variant: 'outline', size: 'sm' }),
                'w-32 justify-center',
              )}
            >
              {row.cta}
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
