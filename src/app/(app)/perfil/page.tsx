import { Page } from '@/components/layout/page'
import { PageHeader } from '@/components/ui/page-header'
import { requireCtx } from '@/lib/authz/server'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { ProfileForm } from './profile-form'

export const instant = false

export const metadata = { title: 'Perfil' }

export default async function PerfilPage() {
  const ctx = await requireCtx()
  const profile = await authAccessQueries.getOwn(ctx)
  return (
    <Page>
      <PageHeader title="Perfil" description="Tu nombre, tu correo y tu contraseña." />
      <ProfileForm profile={profile} />
    </Page>
  )
}
