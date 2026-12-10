import { redirect } from 'next/navigation'
import { formatMoney, parseMoney } from '@citaagil/platform/money'
import { Page } from '@citaagil/platform/layout'
import { PlatformShell } from '@citaagil/platform/shell'
import { Amount } from '@citaagil/platform/ui/amount'
import { Button } from '@citaagil/platform/ui/button'
import { Callout } from '@citaagil/platform/ui/callout'
import { PageHeader } from '@citaagil/platform/ui/page-header'
import { Surface } from '@citaagil/platform/ui/surface'
import { can, type Role } from '@/lib/authz'
import { getSession } from '@/lib/session'
import { SignOutButton } from './sign-out-button'

/** Session via cookies/headers — no static shell. */
export const instant = false

const sample = parseMoney('1,250.50')

export default async function HomePage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const role = (session.user.role as Role | undefined) ?? 'OWNER'
  const demoCanRead = can(
    {
      actor: { kind: 'user', id: session.user.id, role, name: session.user.name },
      venueIds: 'ALL',
    },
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
      headerDesktop={
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span>
            {session.user.name} · {session.user.email}
          </span>
          <SignOutButton />
        </div>
      }
      bottomNav={<div className="flex flex-1 items-center justify-center text-sm">Demo</div>}
    >
      <Page className="motion-reveal space-y-6 py-8">
        <PageHeader
          title="@citaagil/platform"
          description="UI, RBAC helpers, DB kit, money/time, and shared utilities — without salones domain."
        />
        <Callout tone="info">
          Signed in as <strong>{session.user.email}</strong> (role {role}). This repo is the shared
          platform base — not a salones product.
        </Callout>
        <Surface className="space-y-4 p-6">
          <p className="text-sm text-muted-foreground">
            Money helpers: <Amount value={sample} /> ({formatMoney(sample)})
          </p>
          <p className="text-sm text-muted-foreground">
            Demo authz <code className="text-foreground">demo.read</code>:{' '}
            {demoCanRead ? 'allowed' : 'denied'}
          </p>
          <Button type="button">Primary button</Button>
        </Surface>
      </Page>
    </PlatformShell>
  )
}
