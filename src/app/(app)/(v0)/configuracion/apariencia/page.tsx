import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/ui/page-header'
import { Surface } from '@/components/ui/surface'
import { env } from '@/lib/config'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import { AppearanceForm } from './appearance-form'

export const instant = false

export const metadata = { title: 'Apariencia' }

async function logoDataUrl(logoPath: string | null): Promise<string | null> {
  if (!logoPath) return null
  const root = path.resolve(env.FILES_DIR)
  const full = path.resolve(root, logoPath)
  if (full !== root && !full.startsWith(`${root}${path.sep}`)) return null
  try {
    const bytes = await readFile(full)
    const ext = path.extname(full).toLowerCase()
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp'
            ? 'image/webp'
            : null
    if (!mime) return null
    return `data:${mime};base64,${bytes.toString('base64')}`
  } catch {
    return null
  }
}

export default async function AppearancePage() {
  const ctx = await requireCtx()
  if (ctx.actor.kind !== 'user' || ctx.actor.role !== 'OWNER') notFound()
  const [appearance, modules] = await Promise.all([
    appearanceQueries.getAppearance(),
    appearanceQueries.getModules(ctx),
  ])
  return (
    <>
      <PageHeader title="Apariencia" description="Color, logo, esquema y módulos" />
      <Surface>
        <AppearanceForm
        appearance={{
          name: appearance.name,
          primaryColor: appearance.primaryColor,
          menuScheme: appearance.menuScheme,
          logoSrc: await logoDataUrl(appearance.logoPath),
        }}
        modules={modules}
      />
      </Surface>
    </>
  )
}
