import { createElement as h } from 'react'
import { Document, Page, Text } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { sha256 } from '@/modules/documents/domain/hash'
import { pdfMeta } from '@/modules/documents/meta'
import { renderPdf } from '@/modules/documents/render'

const doc = (issuedAt: Date) =>
  h(
    Document,
    pdfMeta(issuedAt, 'Prueba'),
    h(Page, { size: 'LETTER' }, h(Text, null, 'Recibimos de Ana Núñez $5,000.00 — ñ á é í ó ú')),
  )

describe('render de PDF reproducible (CA-20)', () => {
  it('el mismo contenido da el mismo SHA-256 aunque pase el tiempo', async () => {
    const issuedAt = new Date('2026-10-19T18:05:00.000Z')
    const first = await renderPdf(doc(issuedAt))
    // Un segundo completo: si el PDF guardara la hora del render, el hash cambiaría.
    await new Promise((resolve) => setTimeout(resolve, 1_100))
    const second = await renderPdf(doc(issuedAt))
    expect(first.subarray(0, 4).toString()).toBe('%PDF')
    expect(sha256(second)).toBe(sha256(first))
  })

  it('otra fecha de emisión da otro hash', async () => {
    const a = await renderPdf(doc(new Date('2026-10-19T18:05:00.000Z')))
    const b = await renderPdf(doc(new Date('2026-10-20T18:05:00.000Z')))
    expect(sha256(a)).not.toBe(sha256(b))
  })
})
