import Link from 'next/link'
import { Page } from '@/components/layout/page'

export default function AppNotFound() {
  return (
    <Page>
      <div className="grid gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">404</h1>
        <p>No encontramos esta página.</p>
        <Link
          href="/inicio"
          className="inline-flex min-h-11 items-center px-3.5 font-semibold text-primary-on-page"
        >
          Ir a Inicio
        </Link>
      </div>
    </Page>
  )
}
