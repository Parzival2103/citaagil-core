import { createHash } from 'node:crypto'

/** §8.2: `contentHash` de un PDF. Sin dependencias de react-pdf, para que la descarga no lo cargue. */
export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}
