import { NextResponse } from 'next/server'
import { getCtx } from '@/lib/authz/server'
import { isAppError } from '@/lib/errors'
import { instantToLocal } from '@/lib/time'
import { buildExport } from '@/modules/reports/export'
import { settingsQueries } from '@/modules/settings/queries'

export async function GET(request: Request, { params }: { params: Promise<{ report: string }> }) {
  const ctx = await getCtx()
  if (!ctx) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  const url = new URL(request.url)
  try {
    const company = await settingsQueries.getCompany()
    const today = instantToLocal(new Date(), company.timeZone).date
    const from = url.searchParams.get('from')
    const to = url.searchParams.get('to')
    const venueId = url.searchParams.get('venueId')
    const file = await buildExport(ctx, (await params).report, {
      today,
      timeZone: company.timeZone,
      ...(from !== null ? { from } : {}),
      ...(to !== null ? { to } : {}),
      ...(venueId !== null ? { venueId } : {}),
    })
    return new Response(file.body, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${file.filename}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    if (isAppError(error)) {
      return NextResponse.json(
        { error: error.code, message: error.message },
        { status: error.status },
      )
    }
    throw error
  }
}
