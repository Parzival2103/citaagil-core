import { Writable } from 'node:stream'
import pino from 'pino'
import { describe, expect, it } from 'vitest'
import { logger } from '@/lib/logger'

const secrets: { path: string[]; value: string }[] = [
  { path: ['password'], value: 'fake-password' },
  { path: ['token'], value: 'fake-token' },
  { path: ['secret'], value: 'fake-secret' },
  { path: ['BETTER_AUTH_SECRET'], value: 'fake-better-auth-secret' },
  { path: ['LEBYTEK_API_TOKEN'], value: 'fake-lebytek-token' },
  { path: ['SMTP_URL'], value: 'smtp://fake-smtp' },
  { path: ['DATABASE_URL'], value: 'postgresql://fake-root' },
  { path: ['nested', 'password'], value: 'fake-password-nested' },
  { path: ['nested', 'token'], value: 'fake-token-nested' },
  { path: ['nested', 'secret'], value: 'fake-secret-nested' },
  { path: ['nested', 'BETTER_AUTH_SECRET'], value: 'fake-better-auth-secret-nested' },
  { path: ['nested', 'LEBYTEK_API_TOKEN'], value: 'fake-lebytek-token-nested' },
  { path: ['nested', 'SMTP_URL'], value: 'smtp://fake-smtp-nested' },
  { path: ['nested', 'DATABASE_URL'], value: 'postgresql://fake-nested' },
  { path: ['req', 'headers', 'authorization'], value: 'Bearer fake-auth' },
  { path: ['req', 'headers', 'cookie'], value: 'cookie-fake' },
]

function payload(): Record<string, unknown> {
  const root: Record<string, unknown> = {}
  for (const secret of secrets) {
    let cursor = root
    for (let i = 0; i < secret.path.length - 1; i++) {
      const key = secret.path[i]!
      const next = cursor[key]
      if (typeof next !== 'object' || next === null) cursor[key] = {}
      cursor = cursor[key] as Record<string, unknown>
    }
    cursor[secret.path.at(-1)!] = secret.value
  }
  return root
}

function at(record: Record<string, unknown>, path: string[]): unknown {
  let cursor: unknown = record
  for (const key of path) {
    if (typeof cursor !== 'object' || cursor === null) return undefined
    cursor = (cursor as Record<string, unknown>)[key]
  }
  return cursor
}

describe('logger', () => {
  it('redacta secretos de raíz y anidados en la línea JSON', () => {
    const chunks: string[] = []
    const dest = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(chunk.toString())
        callback()
      },
    })
    const holder = logger as unknown as Record<symbol, unknown>
    const streamKey = pino.symbols.streamSym
    const previousStream = holder[streamKey]
    const previousLevel = logger.level
    holder[streamKey] = dest
    logger.level = 'info'
    try {
      logger.info(payload(), 'probe')
    } finally {
      logger.level = previousLevel
      holder[streamKey] = previousStream
    }
    const line = chunks.join('')
    const record = JSON.parse(line) as Record<string, unknown>
    for (const secret of secrets) {
      expect(at(record, secret.path), secret.path.join('.')).toBe('[redactado]')
      expect(line).not.toContain(secret.value)
    }
  })
})
