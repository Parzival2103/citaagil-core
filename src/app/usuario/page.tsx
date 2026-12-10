import { redirect } from 'next/navigation'
import { Page } from '@citaagil/platform/layout'
import { Badge } from '@citaagil/platform/ui/badge'
import { Callout } from '@citaagil/platform/ui/callout'
import { PageHeader } from '@citaagil/platform/ui/page-header'
import { Section } from '@citaagil/platform/ui/section'
import { Surface, raisedStackClass } from '@citaagil/platform/ui/surface'
import { DemoShell } from '@/components/demo-shell'
import { type Role } from '@/lib/authz'
import { getSession } from '@/lib/session'

export const instant = false

export default async function UsuarioPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const role = (session.user.role as Role | undefined) ?? 'OWNER'

  return (
    <DemoShell pathname="/usuario" userName={session.user.name} userEmail={session.user.email}>
      <Page className="motion-reveal space-y-8 py-6 md:py-8">
        <PageHeader
          title="Mi usuario"
          description="Perfil de la sesión actual en el skeleton de plataforma."
        />
        <Callout tone="info">
          Espacio de perfil siempre visible. En un producto real aquí irían teléfono, cambio de
          contraseña y preferencias.
        </Callout>
        <Section id="perfil" title="Perfil">
          <Surface className="space-y-4">
            <div className={raisedStackClass}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm text-muted-foreground">Nombre</p>
                  <p className="text-base font-semibold">{session.user.name}</p>
                </div>
                <Badge>{role}</Badge>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Correo</p>
                <p className="text-base font-semibold [overflow-wrap:anywhere]">
                  {session.user.email}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Identificador</p>
                <p className="font-mono text-sm text-muted-foreground">{session.user.id}</p>
              </div>
            </div>
          </Surface>
        </Section>
      </Page>
    </DemoShell>
  )
}
