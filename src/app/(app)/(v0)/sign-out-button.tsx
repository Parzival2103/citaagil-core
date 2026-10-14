'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { signOut } from '@/lib/auth-client'

export function SignOutButton() {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  return (
    <button
      type="button"
      className="flex min-h-11 items-center px-3 text-sm text-muted-foreground"
      disabled={pending}
      onClick={() => {
        setPending(true)
        void signOut().then(({ error }) => {
          if (error) {
            setPending(false)
            return
          }
          router.replace('/login')
          router.refresh()
        })
      }}
    >
      {pending ? 'Saliendo…' : 'Salir'}
    </button>
  )
}
