import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/admin-guard'
import { writeAdminAudit, clientIp } from '@/lib/admin-audit'
import { validatePassword } from '@/lib/password'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/change-password — แอดมินเปลี่ยนรหัสผ่านของตัวเอง
 *
 * ต้องกรอกรหัสเดิมเสมอ แม้ในกรณีที่ถูกบังคับเปลี่ยนหลังถูกรีเซ็ต
 * เพื่อกันคนที่แอบใช้เครื่องที่เปิดค้างไว้เปลี่ยนรหัสยึดบัญชี
 */
export async function POST(request: NextRequest) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response

  const body = await request.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' }, { status: 400 })

  const currentPassword = String(body.current_password || '')
  const newPassword = String(body.new_password || '')

  if (!currentPassword || !newPassword) {
    return NextResponse.json({ error: 'กรุณากรอกรหัสผ่านให้ครบ' }, { status: 400 })
  }
  if (newPassword === currentPassword) {
    return NextResponse.json({ error: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม' }, { status: 400 })
  }

  const admin = await prisma.admin.findUnique({ where: { id: guard.actorId } })
  if (!admin || admin.deleted_at || admin.status !== 'ACTIVE') {
    return NextResponse.json({ error: 'ไม่พบบัญชีหรือบัญชีถูกระงับ' }, { status: 403 })
  }

  // ตรวจซ้ำฝั่ง server เสมอ เพราะหน้าเว็บถูกข้ามได้ด้วยการยิง API ตรง ๆ
  const weak = validatePassword(newPassword, admin.username)
  if (weak) return NextResponse.json({ error: weak }, { status: 400 })

  if (!(await bcrypt.compare(currentPassword, admin.password_hash))) {
    return NextResponse.json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' }, { status: 400 })
  }

  await prisma.admin.update({
    where: { id: admin.id },
    data: {
      password_hash: await bcrypt.hash(newPassword, 10),
      password_changed_at: new Date(),
      must_change_password: false,
    },
  })

  await writeAdminAudit({
    actorId: admin.id,
    actorUsername: admin.username,
    action: 'CHANGE_OWN_PASSWORD',
    targetId: admin.id,
    targetUsername: admin.username,
    ip: clientIp(request),
  })

  return NextResponse.json({ success: true })
}
