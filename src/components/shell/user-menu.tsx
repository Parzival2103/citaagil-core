import { SignOutButton } from '@/app/(app)/(v0)/sign-out-button'

export function UserMenu({ userName }: { userName: string }) {
  return (
    <div className="flex min-h-11 items-center gap-2">
      <span className="hidden max-w-40 truncate text-sm text-muted-foreground md:inline">
        {userName}
      </span>
      <SignOutButton />
    </div>
  )
}
