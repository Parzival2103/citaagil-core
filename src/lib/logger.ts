import pino from 'pino'
import { env } from './config'

export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'citaagil', version: env.APP_VERSION },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.token',
      '*.secret',
      'DATABASE_URL',
    ],
    censor: '[redactado]',
  },
})
