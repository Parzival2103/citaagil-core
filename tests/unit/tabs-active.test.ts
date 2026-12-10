import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('Tabs: pestaña activa', () => {
  it('pinta la activa con data-active, el atributo que pone Base UI', () => {
    const src = readFileSync('packages/platform/src/components/ui/tabs.tsx', 'utf8')
    const attrs = readFileSync(
      'node_modules/@base-ui/react/tabs/tab/TabsTabDataAttributes.d.ts',
      'utf8',
    )
    expect(attrs).toContain('"data-active"')
    expect(src).toContain('data-active:border-primary-on-page')
    expect(src).not.toContain('data-selected:')
  })
})
