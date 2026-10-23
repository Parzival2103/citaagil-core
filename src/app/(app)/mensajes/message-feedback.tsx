'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'

type Feedback = { announce: (text: string) => void }
const FeedbackContext = createContext<Feedback>({ announce: () => {} })

/**
 * Región `role="status"` de la lista de avisos. Vive encima de la lista y ocupa siempre la misma
 * posición del árbol, así que su texto sobrevive al refresco del Server Component tras `revalidatePath`.
 */
export function MessageFeedbackProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState('')
  return (
    <FeedbackContext.Provider value={{ announce: setText }}>
      <p role="status" aria-live="polite" className={text ? 'mb-3 font-semibold' : 'sr-only'}>
        {text}
      </p>
      {children}
    </FeedbackContext.Provider>
  )
}

export function useMessageFeedback(): Feedback {
  return useContext(FeedbackContext)
}
