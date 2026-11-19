import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { UsersRound } from 'lucide-react'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { IllustratedEmpty } from '@/components/ui/illustrated-empty'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { Page } from '@/components/layout/page'
import { can, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { env } from '@/lib/config'
import { areaOn, currentPlan } from '@/lib/plan'
import { settingsQueries } from '@/modules/settings/queries'
import { systemNotificationsQueries } from '@/modules/system-notifications/queries'
import { GroupNoticeLine } from './group-notice-line'

export const instant = false

export const metadata = { title: 'Avisos del grupo' }

/**
 * Spec avisos-del-sistema §9: los últimos avisos que el sistema manda al grupo de WhatsApp.
 * Solo lectura; mismo permiso y plan que Mensajes.
 */
export default async function AvisosDelGrupoPage() {
  const ctx = await requireCtx()
  if (!areaOn(currentPlan().name, 'whatsapp') || !can(ctx, 'message.manage')) notFound()
  return (
    <Page>
      <PageHeader
        title="Avisos del grupo"
        description="Avisos del sistema que se mandan al grupo de WhatsApp"
        backHref="/mensajes"
        backLabel="Volver a Mensajes"
      />
      <Suspense fallback={<PageSkeleton />}>
        <GroupNotices ctx={ctx} />
      </Suspense>
    </Page>
  )
}

async function GroupNotices({ ctx }: { ctx: Ctx }) {
  const [rows, company] = await Promise.all([
    systemNotificationsQueries.recent(ctx),
    settingsQueries.getCompany(),
  ])
  const hasGroup = Boolean(env.WHATSAPP_GROUP_ID)
  return (
    <div className="grid gap-4">
      {hasGroup ? null : (
        <Callout tone="info">El operador aún no configuró el grupo de avisos.</Callout>
      )}
      {rows.length === 0 ? (
        hasGroup ? (
          <IllustratedEmpty
            icon={<UsersRound className="relative size-12" strokeWidth={1.5} />}
            title="Todavía no hay avisos del grupo"
            description="Cuando alguien registre un evento, un abono o un gasto, el aviso aparecerá aquí."
          />
        ) : null
      ) : (
        // Aunque el grupo se haya quitado, lo que ya se avisó (o falló por no haber grupo, §11) se ve.
        <ul className="grid gap-3">
          {rows.map((row) => (
            <li key={row.id}>
              <Card className="px-4">
                <GroupNoticeLine row={row} timeZone={company.timeZone} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
