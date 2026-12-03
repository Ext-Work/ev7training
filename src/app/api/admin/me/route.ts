import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/admin-guard'
import { getSecurityConfig, daysUntilPasswordExpires } from '@/lib/admin-policy'

export const dynamic = 'force-dynamic'

/** GET /api/admin/me — ข้อมูลบัญชีของตัวเอง สำหรับหน้าโปรไฟล์ */
export async function GET() {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response

  const admin = await prisma.admin.findUnique({
    where: { id: guard.actorId },
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      status: true,
      last_login_at: true,
      password_changed_at: true,
      must_change_password: true,
      created_at: true,
    },
  })

  if (!admin) return NextResponse.json({ error: 'ไม่พบบัญชี' }, { status: 404 })

  const config = await getSecurityConfig()

  return NextResponse.json(
    {
      admin,
      password_policy: {
        max_age_days: config.password_max_age_days,
        days_left: daysUntilPasswordExpires(
          admin.password_changed_at,
          config.password_max_age_days
        ),
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
