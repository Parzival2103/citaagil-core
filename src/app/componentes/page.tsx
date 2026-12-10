import { redirect } from 'next/navigation'
import { Page } from '@citaagil/platform/layout'
import { PageHeader } from '@citaagil/platform/ui/page-header'
import { DemoShell } from '@/components/demo-shell'
import { getSession } from '@/lib/session'
import { ShowcaseGallery } from './showcase-gallery'

export const instant = false

export default async function ComponentesPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  return (
    <DemoShell pathname="/componentes" userName={session.user.name} userEmail={session.user.email}>
      <Page className="motion-reveal space-y-6 py-6 md:py-8">
        <PageHeader
          title="Componentes"
          description="Cobertura amplia del kit: variantes, tamaños, estados y tokens de @citaagil/platform."
        />
        <ShowcaseGallery />
      </Page>
    </DemoShell>
  )
}
