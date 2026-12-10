import { redirect } from 'next/navigation'
import { Page } from '@citaagil/platform/layout'
import { Callout } from '@citaagil/platform/ui/callout'
import { PageHeader } from '@citaagil/platform/ui/page-header'
import { Section } from '@citaagil/platform/ui/section'
import { Surface, listStackClass, raisedRowClass } from '@citaagil/platform/ui/surface'
import { DemoShell } from '@/components/demo-shell'
import { env } from '@/lib/env'
import { getSession } from '@/lib/session'

export const instant = false

const ROWS = [
  { label: 'Modo de app', valueKey: 'mode' },
  { label: 'URL de la app', valueKey: 'url' },
  { label: 'Paquete UI', valueKey: 'ui' },
  { label: 'Idioma de demo', valueKey: 'locale' },
] as const

export default async function ConfiguracionPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const values: Record<(typeof ROWS)[number]['valueKey'], string> = {
    mode: env.APP_MODE,
    url: env.APP_URL,
    ui: '@citaagil/platform',
    locale: 'es-MX (formatters)',
  }

  return (
    <DemoShell
      pathname="/configuracion"
      userName={session.user.name}
      userEmail={session.user.email}
    >
      <Page className="motion-reveal space-y-8 py-6 md:py-8">
        <PageHeader
          title="Configuración"
          description="Ajustes de ejemplo del skeleton. Sin paneles de salones ni plan comercial."
        />
        <Callout tone="info">
          Sección siempre presente. Un producto real cablearía apariencia, equipo y módulos aquí.
        </Callout>
        <Section id="ajustes" title="Ajustes de demo">
          <Surface>
            <ul className={listStackClass}>
              {ROWS.map((row) => (
                <li key={row.valueKey} className={raisedRowClass}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-muted-foreground">{row.label}</span>
                    <span className="block font-medium [overflow-wrap:anywhere]">
                      {values[row.valueKey]}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Surface>
        </Section>
      </Page>
    </DemoShell>
  )
}
