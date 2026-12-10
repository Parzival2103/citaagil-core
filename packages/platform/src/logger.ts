import pino, { type Logger } from 'pino'

const DEFAULT_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  '*.password',
  '*.token',
  '*.secret',
  'DATABASE_URL',
  'password',
  'token',
  'secret',
  'BETTER_AUTH_SECRET',
  'LEBYTEK_API_TOKEN',
  'SMTP_URL',
  '*.BETTER_AUTH_SECRET',
  '*.LEBYTEK_API_TOKEN',
  '*.SMTP_URL',
  '*.DATABASE_URL',
] as const

export type CreateLoggerOptions = {
  level: string
  service: string
  version: string
  /** Rutas extra a redactar (se suman a las de plataforma). */
  redactPaths?: string[]
}

/** Logger pino de plataforma. Cada app pasa `service`/`version`/`level` desde su env. */
export function createLogger(opts: CreateLoggerOptions): Logger {
  return pino({
    level: opts.level,
    base: { service: opts.service, version: opts.version },
    redact: {
      paths: [...DEFAULT_REDACT_PATHS, ...(opts.redactPaths ?? [])],
      censor: '[redactado]',
    },
  })
}
