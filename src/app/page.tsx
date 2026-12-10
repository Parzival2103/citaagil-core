import { redirect } from 'next/navigation'
import { CalendarDays, CircleDollarSign, Users } from 'lucide-react'
import { formatMoney, parseMoney } from '@citaagil/platform/money'
import { Page } from '@citaagil/platform/layout'
import { Callout } from '@citaagil/platform/ui/callout'
import { KpiCard } from '@citaagil/platform/ui/kpi'
import { PageHeader } from '@citaagil/platform/ui/page-header'
import { Section } from '@citaagil/platform/ui/section'
import { DemoShell } from '@/components/demo-shell'
import { getSession } from '@/lib/session'

/** Session via cookies/headers — no static shell. */
export const instant = false

/** Placeholder figures so Inicio is never empty without product data. */
const DEMO_KPIS = [
  {
    label: 'Ingresos del mes',
    value: formatMoney(parseMoney('128,450.00')),
    tone: 'success' as const,
    icon: <CircleDollarSign className="size-5" />,
    note: 'Ejemplo — sin datos reales',
  },
  {
    label: 'Eventos activos',
    value: '12',
    tone: 'primary' as const,
    icon: <CalendarDays className="size-5" />,
    note: 'Placeholder',
  },
  {
    label: 'Clientes',
    value: '48',
    tone: 'lilac' as const,
    icon: <Users className="size-5" />,
    note: 'Placeholder',
  },
  {
    label: 'Por cobrar',
    value: formatMoney(parseMoney('23,900.00')),
    tone: 'warning' as const,
    icon: <CircleDollarSign className="size-5" />,
    note: 'Ejemplo',
  },
]

export default async function HomePage() {
  const session = await getSession()
  if (!session) redirect('/login')

  return (
    <DemoShell pathname="/" userName={session.user.name} userEmail={session.user.email}>
      <Page className="motion-reveal space-y-8 py-6 md:py-8">
        <PageHeader
          title="Inicio"
          description="Resumen de ejemplo del skeleton. Los productos reales llenan estos KPIs con datos propios."
        />
        <Callout tone="info">
          Demo sin dominio salones: las cifras son placeholders para que Inicio siempre muestre
          algo.
        </Callout>
        <Section id="inicio-kpis" title="Indicadores">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {DEMO_KPIS.map((kpi) => (
              <KpiCard
                key={kpi.label}
                label={kpi.label}
                value={kpi.value}
                tone={kpi.tone}
                icon={kpi.icon}
                note={kpi.note}
              />
            ))}
          </div>
        </Section>
      </Page>
    </DemoShell>
  )
}
