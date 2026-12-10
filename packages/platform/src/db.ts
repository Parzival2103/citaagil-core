import { isRetryableTxError, pgErrorCode } from './pg-error'

export type WithTxLogger = {
  warn: (obj: Record<string, unknown>, msg: string) => void
}

/**
 * Prisma `$transaction` mínimo que necesita `createWithTx`. Tipado laxo a propósito: el cliente
 * generado de cada app sobrecarga `$transaction` y no encaja en una firma estricta compartida.
 */
export type TransactionRunner<Tx> = {
  $transaction: (
    fn: (tx: Tx) => Promise<unknown>,
    options: {
      isolationLevel: unknown
      timeout: number
      maxWait: number
    },
  ) => Promise<unknown>
}

export type CreateWithTxOptions<Tx> = {
  prisma: TransactionRunner<Tx>
  /** Valor de `Prisma.TransactionIsolationLevel.ReadCommitted` (u otro) de la app. */
  isolationLevel: unknown
  logger: WithTxLogger
  /** Por defecto: deadlock/serialization (`40P01`/`40001`/`P2034`). */
  isRetryable?: (e: unknown) => boolean
}

/**
 * §5.4: `READ COMMITTED`. Solo errores reintentables se reintentan, hasta `retries` veces,
 * repitiendo `fn` completa en una transacción nueva.
 */
export function createWithTx<Tx>(opts: CreateWithTxOptions<Tx>) {
  const isRetryable = opts.isRetryable ?? isRetryableTxError
  return async function withTx<T>(
    fn: (tx: Tx) => Promise<T>,
    runOpts: { timeoutMs?: number; retries?: number } = {},
  ): Promise<T> {
    const retries = runOpts.retries ?? 2
    for (let attempt = 0; ; attempt += 1) {
      try {
        return (await opts.prisma.$transaction(fn, {
          isolationLevel: opts.isolationLevel,
          timeout: runOpts.timeoutMs ?? 15_000,
          maxWait: 5_000,
        })) as T
      } catch (e) {
        if (attempt >= retries || !isRetryable(e)) throw e
        opts.logger.warn(
          { attempt: attempt + 1, sqlstate: pgErrorCode(e) },
          'transacción reintentada por bloqueo mutuo o serialización',
        )
      }
    }
  }
}
