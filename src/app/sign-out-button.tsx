'use client'

import { useRouter } from 'next/navigation'
import { signOut } from '@/lib/auth-client'
import { Button } from '@citaagil/platform/ui/button'

export function SignOutButton() {
  const router = useRouter()
  return (
    <Button
      type="button"
      variant="outline"
      onClick={async () => {
        await signOut()
        router.replace('/login')
        router.refresh()
      }}
    >
      Sign out
    </Button>
  )
}
