import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSuperAdmin } from '@/lib/admin-guard'
import { getSecurityConfig, SECURITY_CONFIG_ID } from '@/lib/admin-policy'
import { writeAdminAudit, clientIp } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

/** GET /api/admin/users/policy — อ่านค่านโยบายรหัสผ่าน */
export async function GET() {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return guard.response

  const config = await getSecurityConfig()
  return NextResponse.json({ config }, { headers: { 'Cache-Control': 'no-store' } })
}

/** PUT /api/admin/users/policy — ตั้งจำนวนวันก่อนบังคับเปลี่ยนรหัส (0 = ไม่บังคับ) */
export async function PUT(request: NextRequest) {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return guard.response

  const body = await request.json().catch(() => null)
  const days = Number(body?.password_max_age_days)

  if (!Number.isInteger(days) || days < 0 || days > 3650) {
    return NextResponse.json(
      { error: 'จำนวนวันต้องเป็นจำนวนเต็ม 0-3650 (0 = ไม่บังคับเปลี่ยนตามรอบ)' },
      { status: 400 }
    )
  }

  const before = await getSecurityConfig()
  const config = await prisma.adminSecurityConfig.update({
    where: { id: SECURITY_CONFIG_ID },
    data: { password_max_age_days: days },
  })

  await writeAdminAudit({
    actorId: guard.actorId,
    actorUsername: guard.actorUsername,
    action: 'UPDATE_POLICY',
    detail: { password_max_age_days: { from: before.password_max_age_days, to: days } },
    ip: clientIp(request),
  })

  return NextResponse.json({ config })
}
