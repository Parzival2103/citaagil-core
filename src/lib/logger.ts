import { createLogger } from '@citaagil/platform/logger'
import { env } from './config'

export const logger = createLogger({
  level: env.LOG_LEVEL,
  service: 'citaagil',
  version: env.APP_VERSION,
})
