import 'server-only'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { isRole, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'

export async function buildUserCtx(userId: string): Promise<Ctx | null> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    include: { venueAssignments: { select: { venueId: true } } },
  })
  if (!u || u.archivedAt || !isRole(u.role)) return null
  return {
    actor: { kind: 'user', id: u.id, role: u.role, name: u.name },
    venueIds: u.role === 'OWNER' ? 'ALL' : u.venueAssignments.map((a) => a.venueId),
  }
}

export async function getCtx(): Promise<Ctx | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  return buildUserCtx(session.user.id)
}

export async function requireCtx(): Promise<Ctx> {
  const ctx = await getCtx()
  if (!ctx) redirect('/login')
  return ctx
}
