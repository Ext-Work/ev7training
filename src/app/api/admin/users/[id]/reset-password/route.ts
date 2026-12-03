import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { requireSuperAdmin } from '@/lib/admin-guard'
import { generateStrongPassword } from '@/lib/password'
import { writeAdminAudit, clientIp } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/users/[id]/reset-password
 *
 * สุ่มรหัสชั่วคราวให้ใหม่ ส่งกลับครั้งเดียวเพื่อให้ SUPER_ADMIN ส่งต่อให้เจ้าตัว
 * แล้วบังคับเปลี่ยนรหัสตอนล็อกอินครั้งถัดไป รหัสชั่วคราวจึงใช้ได้ครั้งเดียว
 * (หน้าบังคับเปลี่ยนรหัสอยู่ใน Phase 3)
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return guard.response

  const { id } = await params

  const target = await prisma.admin.findUnique({ where: { id } })
  if (!target || target.deleted_at) {
    return NextResponse.json({ error: 'ไม่พบผู้ใช้' }, { status: 404 })
  }

  const password = generateStrongPassword()

  await prisma.admin.update({
    where: { id },
    data: {
      password_hash: await bcrypt.hash(password, 10),
      password_changed_at: new Date(),
      must_change_password: true,
    },
  })

  await writeAdminAudit({
    actorId: guard.actorId,
    actorUsername: guard.actorUsername,
    action: 'RESET_PASSWORD',
    targetId: target.id,
    targetUsername: target.username,
    ip: clientIp(request),
  })

  return NextResponse.json({ password, username: target.username })
}
