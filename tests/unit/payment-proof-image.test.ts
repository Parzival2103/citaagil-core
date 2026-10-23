import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'
import { logger } from '@/lib/logger'
import { compactProofImage } from '@/modules/payments/proof-image'

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#336699' } })

describe('compactación del comprobante (decisión 12 de V6a)', () => {
  it('reduce el lado mayor a 2000 px y entrega JPEG', async () => {
    const out = await compactProofImage(await solid(3000, 1500).png().toBuffer())
    const meta = await sharp(out).metadata()
    expect(meta.format).toBe('jpeg')
    expect([meta.width, meta.height]).toEqual([2000, 1000])
  })

  it('no agranda una imagen pequeña', async () => {
    const out = await compactProofImage(await solid(800, 600).jpeg().toBuffer())
    const meta = await sharp(out).metadata()
    expect([meta.width, meta.height]).toEqual([800, 600])
  })

  it('quita los metadatos: EXIF y GPS no sobreviven', async () => {
    const withExif = await solid(200, 100)
      .jpeg()
      .withExif({ IFD0: { Copyright: 'secreto' } })
      .toBuffer()
    expect((await sharp(withExif).metadata()).exif).toBeDefined()
    const out = await compactProofImage(withExif)
    expect((await sharp(out).metadata()).exif).toBeUndefined()
  })

  it('aplica la orientación EXIF antes de quitarla', async () => {
    const rotated = await solid(300, 100).jpeg().withMetadata({ orientation: 6 }).toBuffer()
    const meta = await sharp(await compactProofImage(rotated)).metadata()
    expect([meta.width, meta.height]).toEqual([100, 300])
  })

  it('aplana la transparencia sobre blanco', async () => {
    const png = await sharp({
      create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer()
    const { data } = await sharp(await compactProofImage(png))
      .raw()
      .toBuffer({ resolveWithObject: true })
    expect(data[0]).toBeGreaterThan(240)
  })

  it('rechaza un archivo que parece imagen pero no decodifica', async () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined)
    await expect(
      compactProofImage(new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02])),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'proof',
    })
    vi.restoreAllMocks()
  })

  it('registra la causa real antes de devolver el error de validación', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined)
    try {
      await expect(
        compactProofImage(new Uint8Array([0xff, 0xd8, 0xff, 0x00])),
      ).rejects.toMatchObject({
        code: 'VALIDATION',
      })
      expect(warn).toHaveBeenCalledTimes(1)
      const [fields] = warn.mock.calls[0] as [{ err: unknown; bytes: number }, string]
      expect(fields.err).toBeInstanceOf(Error)
      expect(fields.bytes).toBe(4)
    } finally {
      warn.mockRestore()
    }
  })
})
