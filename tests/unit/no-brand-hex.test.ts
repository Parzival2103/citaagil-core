import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

describe('sin hex de marca fuera del tema', () => {
  it('src y packages/platform no tienen #RRGGBB salvo el theme', () => {
    const cwd = process.cwd()
    const roots = [join(cwd, 'src'), join(cwd, 'packages', 'platform', 'src')]
    const allowedTheme = new Set([
      join(cwd, 'src', 'lib', 'theme'),
      join(cwd, 'packages', 'platform', 'src', 'theme'),
    ])
    const generatedDir = join(cwd, 'src', 'generated')
    const hits: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) {
          // El cliente de Prisma incrusta el schema, incluido el default de primary_color.
          if (allowedTheme.has(p) || p === generatedDir) continue
          walk(p)
          continue
        }
        if (!/\.(ts|tsx|css)$/.test(name)) continue
        if (/#[0-9A-Fa-f]{6}\b/.test(readFileSync(p, 'utf8'))) hits.push(p)
      }
    }
    for (const root of roots) walk(root)
    expect(hits).toEqual([])
  })
})
