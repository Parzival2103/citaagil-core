import { EVENTS, PAYMENTS } from './fixtures'

export function eventBalance(eventId: string): {
  contracted: bigint
  collected: bigint
  pending: bigint
  credit: bigint
} {
  const event = EVENTS.find((item) => item.id === eventId)
  const contracted = event?.contracted ?? 0n
  let collected = 0n
  for (const payment of PAYMENTS) {
    if (payment.eventId === eventId) collected += payment.amount
  }
  const pending = contracted > collected ? contracted - collected : 0n
  const credit = collected > contracted ? collected - contracted : 0n
  return { contracted, collected, pending, credit }
}

export function balanceAfter(
  pending: bigint,
  credit: bigint,
  typed: bigint | null,
): {
  pending: bigint
  credit: bigint
} {
  if (typed === null) return { pending, credit }
  if (typed > pending) return { pending: 0n, credit: credit + (typed - pending) }
  return { pending: pending - typed, credit }
}
