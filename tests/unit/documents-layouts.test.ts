import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { logoAssetPath } from '@/modules/documents/assets'
import { sha256 } from '@/modules/documents/domain/hash'
import type { LayoutInput } from '@/modules/documents/layouts'
import { renderIssued } from '@/modules/documents/render'
import {
  CONTRACT_BODY_V1,
  STATEMENT_BODY_V1,
  contractSnapshot,
  statementSnapshot,
} from '../helpers/document-snapshots'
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

/** Hashes fijos de los layouts v1 de V4b. Si cambian, alguien editó un layout publicado (I-05). */
const CONTRACT_V1_SHA256 = 'd7c4875d7905f193b905adfe13dbb530075f5a965f63ad0c936c490d7fb325e3'
const STATEMENT_V1_SHA256 = '4ca5c30a896b7824340993d0adcf0fa176092fc129d158a85bada36a62a8619e'

const contractInput: LayoutInput = {
  kind: 'CONTRACT',
  layoutVersion: 1,
  snapshot: contractSnapshot,
  folio: 'C-000042',
  templateBody: CONTRACT_BODY_V1,
  issuedAt: new Date('2026-10-19T18:05:00.000Z'),
  logoPath: null,
}

const statementInput: LayoutInput = {
  kind: 'STATEMENT',
  layoutVersion: 1,
  snapshot: statementSnapshot,
  folio: 'E-000007',
  templateBody: STATEMENT_BODY_V1,
  issuedAt: new Date('2026-10-19T18:05:00.000Z'),
  logoPath: null,
}

describe('layouts CONTRACT v1 y STATEMENT v1 (I-05, CA-20)', () => {
  it('contrato: dos renders, mismo hash, y el hash fijo del layout', async () => {
    const first = sha256(await renderIssued(contractInput))
    expect(sha256(await renderIssued(contractInput))).toBe(first)
    expect(first).toBe(CONTRACT_V1_SHA256)
  })

  it('estado de cuenta: dos renders, mismo hash, y el hash fijo del layout', async () => {
    const first = sha256(await renderIssued(statementInput))
    expect(sha256(await renderIssued(statementInput))).toBe(first)
    expect(first).toBe(STATEMENT_V1_SHA256)
  })

  it('un estado de cuenta largo pasa a varias páginas sin perder el hash reproducible', async () => {
    const long: LayoutInput = {
      ...statementInput,
      snapshot: {
        ...statementSnapshot,
        movements: Array.from({ length: 80 }, (_, i) => ({
          dateLabel: '19 oct 2026',
          concept: `Abono · Efectivo · ref ${i + 1}`,
          amount: '10000',
        })),
      },
    }
    const bytes = await renderIssued(long)
    expect(bytes.toString('latin1').match(/\/Type \/Page\b/g)?.length ?? 0).toBeGreaterThan(1)
    expect(sha256(await renderIssued(long))).toBe(sha256(bytes))
  })

  it('el tipo del snapshot tiene que coincidir con el del documento', () => {
    expect(() => renderIssued({ ...contractInput, snapshot: statementSnapshot })).toThrow(
      /Sin layout/,
    )
  })
})
