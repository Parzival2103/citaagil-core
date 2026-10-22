import Link from 'next/link'
import { cn } from 'cn'

export function SegmentedControl({
  label,
  items,
}: {
  label: string
  items: { href: string; label: string; active: boolean }[]
}) {
  return (
    <nav aria-label={label}>
      <ul className="inline-flex flex-wrap gap-0.5 rounded-md border border-border-control p-0.5">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.active ? 'true' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center rounded px-3',
                item.active ? 'bg-primary font-semibold text-primary-foreground' : 'hover:bg-muted',
              )}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
