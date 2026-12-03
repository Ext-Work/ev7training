import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSuperAdmin } from '@/lib/admin-guard'

export const dynamic = 'force-dynamic'

/** GET /api/admin/users/audit-log — ประวัติการกระทำกับบัญชีแอดมิน ล่าสุดขึ้นก่อน */
export async function GET(request: NextRequest) {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return guard.response

  const searchParams = request.nextUrl.searchParams
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10) || 20))

  const [logs, total] = await Promise.all([
    prisma.adminAuditLog.findMany({
      orderBy: { created_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.adminAuditLog.count(),
  ])

  return NextResponse.json(
    {
      logs,
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
