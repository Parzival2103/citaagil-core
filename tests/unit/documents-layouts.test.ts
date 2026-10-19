import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { logoAssetPath } from '@/modules/documents/assets'
import { sha256 } from '@/modules/documents/domain/hash'
import type { LayoutInput } from '@/modules/documents/layouts'
import { renderIssued } from '@/modules/documents/render'
import { RECEIPT_BODY_V1, receiptSnapshot } from '../helpers/receipt-snapshot'

/**
 * Hash fijo del layout RECEIPT v1 con `receiptSnapshot` y sin logo. Si cambia, alguien editó un
 * layout publicado (I-05): se revierte el cambio y se crea `receipt.v2.tsx`.
 */
const RECEIPT_V1_SHA256 = '0dddbd6f499c206130de667934e821ad7ac6f12ba916f25e960eff3994744292'

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

const input: LayoutInput = {
  kind: 'RECEIPT',
  layoutVersion: 1,
  snapshot: receiptSnapshot,
  folio: 'R-000123',
  templateBody: RECEIPT_BODY_V1,
  issuedAt: new Date('2026-10-19T18:05:00.000Z'),
  logoPath: null,
}

describe('layout RECEIPT v1 (I-05, CA-20)', () => {
  it('dos renders dan el mismo hash, y es el hash fijo del layout', async () => {
    const first = sha256(await renderIssued(input))
    const second = sha256(await renderIssued(input))
    expect(second).toBe(first)
    expect(first).toBe(RECEIPT_V1_SHA256)
  })

  it('con logo PNG el PDF cambia; con WebP no hay ruta de logo', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'citaagil-logo-'))
    const sha = sha256(PNG_1PX)
    await mkdir(path.join(dir, 'documents', 'assets'), { recursive: true })
    await writeFile(path.join(dir, 'documents', 'assets', `${sha}.png`), PNG_1PX)
    const logoPath = logoAssetPath(dir, { sha256: sha, ext: 'png' })
    expect(logoPath).toBe(path.join(dir, 'documents', 'assets', `${sha}.png`))
    const withLogo = sha256(await renderIssued({ ...input, logoPath }))
    expect(withLogo).not.toBe(sha256(await renderIssued(input)))
    expect(logoAssetPath(dir, { sha256: sha, ext: 'webp' })).toBeNull()
    expect(logoAssetPath(dir, null)).toBeNull()
  })

  it('un tipo o versión sin layout es un error', () => {
    expect(() => renderIssued({ ...input, layoutVersion: 2 })).toThrow(/Sin layout/)
  })
})
