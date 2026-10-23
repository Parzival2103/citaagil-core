'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from 'cn'

const ITEMS = [
  { href: '/configuracion/empresa', label: 'Empresa' },
  { href: '/configuracion/apariencia', label: 'Apariencia' },
  { href: '/configuracion/salones', label: 'Salones' },
  { href: '/configuracion/equipo', label: 'Equipo' },
  { href: '/configuracion/plantillas-whatsapp', label: 'Plantillas de WhatsApp' },
] as const

export function ConfigNav({ templates }: { templates: boolean }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Configuración" className="flex gap-1 overflow-x-auto border-b border-border">
      {ITEMS.filter((item) =>
        item.href === '/configuracion/plantillas-whatsapp' ? templates : true,
      ).map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={pathname === item.href ? 'page' : undefined}
          className={cn(
            'inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm',
            pathname === item.href
              ? 'border-primary-on-page font-semibold text-primary-on-page'
              : 'border-transparent text-muted-foreground',
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}

export function ConfigNavFallback({ templates }: { templates: boolean }) {
  return (
    <nav aria-label="Configuración" className="flex gap-1 overflow-x-auto border-b border-border">
      {ITEMS.filter((item) =>
        item.href === '/configuracion/plantillas-whatsapp' ? templates : true,
      ).map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="inline-flex min-h-11 shrink-0 items-center border-b-2 border-transparent px-3 text-sm text-muted-foreground"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}
