'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'

type Notice = { notify: (message: string) => void; clear: () => void }

const NoticeContext = createContext<Notice>({ notify: () => {}, clear: () => {} })

/**
 * Aviso que sobrevive al repintado de la cola. Cuando otra persona ya revisó el abono, la tarjeta
 * desaparece al volver a leer la cola; el mensaje («Ya fue revisado por …») vive aquí, fuera de la
 * tarjeta, hasta que se descarta o se decide otro abono.
 */
export function ReviewNotice({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null)
  const clear = useCallback(() => setMessage(null), [])
  const value = useMemo(() => ({ notify: setMessage, clear }), [clear])
  return (
    <NoticeContext.Provider value={value}>
      {message ? (
        <Callout tone="warning" className="flex flex-wrap items-center justify-between gap-2">
          <span className="[overflow-wrap:anywhere]">
            {message}. La cola ya se actualizó.
          </span>
          <Button type="button" variant="ghost" onClick={clear}>
            Entendido
          </Button>
        </Callout>
      ) : null}
      {children}
    </NoticeContext.Provider>
  )
}

export function useReviewNotice(): Notice {
  return useContext(NoticeContext)
}
