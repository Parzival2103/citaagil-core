import { Page } from '@/components/layout/page'

export default function AppLoading() {
  return (
    <Page>
      <div aria-hidden="true" className="grid gap-4">
        <div className="h-10 animate-pulse rounded-md bg-muted" />
        <div className="h-32 animate-pulse rounded-md bg-muted" />
        <div className="h-24 animate-pulse rounded-md bg-muted" />
        <div className="h-24 animate-pulse rounded-md bg-muted" />
      </div>
    </Page>
  )
}
