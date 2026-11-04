import type { ReactNode } from 'react'
import Image from 'next/image'
import { Building2, Package, Settings2, Sparkles, Store, Users } from 'lucide-react'
import { cn } from 'cn'
import type { BarSegment } from './wizard-bar'
import type { WizardId } from '@/modules/onboarding/domain'

const STEP_ICON: Record<WizardId, typeof Store> = {
  empresa: Store,
  salon: Building2,
  politicas: Settings2,
  catalogo: Package,
  equipo: Users,
  listo: Sparkles,
}

export function WizardFrame({
  title,
  description,
  bar,
  position,
  total,
  children,
}: {
  title: string
  description: string
  bar: BarSegment[]
  position: number
  total: number
  children: ReactNode
}) {
  const current = bar[position - 1]?.id ?? 'empresa'
  const Icon = STEP_ICON[current]

  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden md:block">
        <div className="absolute -left-32 -top-32 size-[30rem] rounded-full bg-primary/5 blur-3xl" />
        <div className="absolute -right-24 top-1/4 size-[24rem] rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -bottom-32 left-1/4 size-[22rem] rounded-full bg-primary/5 blur-3xl" />
      </div>

      <div className="relative mx-auto flex min-h-dvh w-full max-w-4xl flex-col md:px-6 md:py-8">
        <div className="flex flex-1 flex-col overflow-hidden bg-card md:min-h-[calc(100dvh-4rem)] md:rounded-[1.75rem] md:border md:border-border/80 md:shadow-xl">
          <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 md:px-10">
            <Image
              src="/pwa/icon-192.png"
              alt="Cita Ágil"
              width={44}
              height={44}
              className="size-11 rounded-lg ring-1 ring-foreground/10"
            />
            <p className="hidden text-sm text-muted-foreground sm:block">Tu negocio, ágil</p>
          </header>

          <div className="flex flex-1 flex-col gap-6 px-5 pb-32 pt-6 md:gap-7 md:px-10 md:py-8">
            <div className="grid gap-3">
              <p className="text-sm font-medium text-muted-foreground">
                Paso {position} de {total}
              </p>
              <ol aria-label="Avance" className="grid auto-cols-fr grid-flow-col gap-1.5">
                {bar.map((segment) => (
                  <li
                    key={segment.id}
                    aria-current={segment.state === 'current' ? 'step' : undefined}
                    className={cn(
                      'h-1.5 rounded-full md:h-2',
                      segment.state === 'todo' ? 'bg-muted' : 'bg-primary',
                    )}
                  >
                    <span className="sr-only">
                      {segment.label}
                      {segment.state === 'done'
                        ? ' (hecho)'
                        : segment.state === 'current'
                          ? ' (actual)'
                          : ''}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary md:size-14"
              >
                <Icon className="size-6 md:size-7" />
              </span>
              <div className="grid gap-1">
                <h1 className="text-2xl font-semibold tracking-tight md:text-[1.75rem]">{title}</h1>
                <p className="text-sm text-muted-foreground md:text-base">{description}</p>
              </div>
            </div>

            <div className="flex flex-1 flex-col">{children}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
