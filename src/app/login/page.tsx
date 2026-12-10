import { redirect } from 'next/navigation'
import { Callout } from '@citaagil/platform/ui/callout'
import { env } from '@/lib/env'
import { getSession } from '@/lib/session'
import { LoginForm } from './login-form'

/** Session check via cookies/headers — no static shell. */
export const instant = false

export default async function LoginPage() {
  if (await getSession()) redirect('/')

  const showDemoHints = env.APP_MODE === 'rehearsal' || env.APP_MODE === 'dev'

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">citaagil-core</h1>
        <p className="text-sm text-muted-foreground">Platform demo sign-in</p>
      </div>
      {showDemoHints ? (
        <Callout tone="info">
          Demo credentials (from <code>pnpm seed:demo</code>):
          <br />
          <strong>{env.DEMO_EMAIL}</strong>
          <br />
          password: <strong>{env.DEMO_PASSWORD}</strong>
        </Callout>
      ) : null}
      {showDemoHints ? (
        <LoginForm defaultEmail={env.DEMO_EMAIL} defaultPassword={env.DEMO_PASSWORD} />
      ) : (
        <LoginForm />
      )}
    </main>
  )
}
