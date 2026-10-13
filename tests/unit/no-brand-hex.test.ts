import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

describe('sin hex de marca fuera del tema', () => {
  it('src no tiene #RRGGBB salvo src/lib/theme', () => {
    const root = join(process.cwd(), 'src')
    const themeDir = join(root, 'lib', 'theme')
    const hits: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) {
          if (p === themeDir) continue
          walk(p)
          continue
        }
        if (!/\.(ts|tsx|css)$/.test(name)) continue
        if (/#[0-9A-Fa-f]{6}\b/.test(readFileSync(p, 'utf8'))) hits.push(p)
      }
    }
    walk(root)
    expect(hits).toEqual([])
  })
})
