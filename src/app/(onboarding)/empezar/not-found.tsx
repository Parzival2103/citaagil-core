import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'

export default function OnboardingNotFound() {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-lg place-content-center gap-3 px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">No encontramos esta página.</h1>
      <p className="text-sm text-muted-foreground">Ese paso no existe en tu plan.</p>
      <Link href="/inicio" className={cn(buttonVariants(), 'justify-self-center')}>
        Ir a Inicio
      </Link>
    </main>
  )
}
