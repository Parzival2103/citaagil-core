import { formatMoney, parseMoney } from '@citaagil/platform/money'
import { Page } from '@citaagil/platform/layout'
import { PlatformShell } from '@citaagil/platform/shell'
import { Amount } from '@citaagil/platform/ui/amount'
import { Button } from '@citaagil/platform/ui/button'
import { Callout } from '@citaagil/platform/ui/callout'
import { PageHeader } from '@citaagil/platform/ui/page-header'
import { Surface } from '@citaagil/platform/ui/surface'
import { can } from '@/lib/authz'

const sample = parseMoney('1,250.50')

export default function HomePage() {
  const demoCanRead = can(
    { actor: { kind: 'user', id: 'demo', role: 'OWNER', name: 'Demo' }, venueIds: 'ALL' },
    'demo.read',
  )

  return (
    <PlatformShell
      brand={<div className="px-2 py-3 text-lg font-semibold tracking-tight">citaagil-core</div>}
      sideNav={
        <p className="px-2 text-sm text-muted-foreground">
          Skeleton demo. Product apps live elsewhere.
        </p>
      }
      headerMobile={<div className="font-semibold">citaagil-core</div>}
      headerDesktop={<span className="text-sm text-muted-foreground">platform demo</span>}
      bottomNav={<div className="flex flex-1 items-center justify-center text-sm">Demo</div>}
    >
      <Page className="motion-reveal space-y-6 py-8">
        <PageHeader
          title="@citaagil/platform"
          description="UI, RBAC helpers, DB kit, money/time, and shared utilities — without salones domain."
        />
        <Callout tone="info">
          This repo is the shared platform base. Venue/Event/Occupancy/Payments, landing,
          onboarding, WhatsApp/PDF ops, and salones Actions matrices belong in product apps.
        </Callout>
        <Surface className="space-y-4 p-6">
          <p className="text-sm text-muted-foreground">
            Money helpers: <Amount value={sample} /> ({formatMoney(sample)})
          </p>
          <p className="text-sm text-muted-foreground">
            Demo authz <code className="text-foreground">demo.read</code>:{' '}
            {demoCanRead ? 'allowed for OWNER' : 'denied'}
          </p>
          <Button type="button">Primary button</Button>
        </Surface>
      </Page>
    </PlatformShell>
  )
}
