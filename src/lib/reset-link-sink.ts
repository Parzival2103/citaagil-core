import { env } from './config'
import { logger } from './logger'

export type ResetLinkHandler = (email: string, url: string) => Promise<void>
let override: ResetLinkHandler | null = null

export function setResetLinkHandler(fn: ResetLinkHandler | null): void {
  override = fn
}

export const resetLinkSink = {
  async deliver(email: string, url: string): Promise<void> {
    if (override) return override(email, url)
    if (env.SMTP_URL) {
      // V8/V9: envío SMTP real. En V0 se deja constancia de que SMTP está configurado pero no implementado.
      logger.warn(
        { email },
        'SMTP configurado pero el envío de correo se implementa en una entrega posterior',
      )
      return
    }
    logger.warn(
      { email },
      'Solicitud de restablecimiento sin canal de entrega: usar cli reset-access o enlace del propietario',
    )
  },
}
