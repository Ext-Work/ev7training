import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireSuperAdmin, countActiveSuperAdmins } from '@/lib/admin-guard'
import { writeAdminAudit, clientIp } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

const SAFE_SELECT = {
  id: true,
  username: true,
  name: true,
  role: true,
  status: true,
  last_login_at: true,
  password_changed_at: true,
  must_change_password: true,
  created_at: true,
} satisfies Prisma.AdminSelect

/**
 * PUT /api/admin/users/[id] — แก้ชื่อ สิทธิ์ และสถานะ
 *
 * ไม่ให้แก้ username เพราะเป็นชื่อที่ audit log และ created_by อ้างถึง
 * ถ้าเปลี่ยนได้ ประวัติย้อนหลังจะชี้ไปผิดคน
 */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return guard.response

  const { id } = await params
  const body = await request.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' }, { status: 400 })

  const target = await prisma.admin.findUnique({ where: { id } })
  if (!target || target.deleted_at) {
    return NextResponse.json({ error: 'ไม่พบผู้ใช้' }, { status: 404 })
  }

  const isSelf = target.id === guard.actorId
  const nextRole = body.role === undefined ? target.role : body.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN'
  const nextStatus = body.status === undefined ? target.status : body.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE'
  const nextName = body.name === undefined ? target.name : String(body.name).trim()

  if (!nextName) {
    return NextResponse.json({ error: 'กรุณากรอกชื่อ-นามสกุล' }, { status: 400 })
  }

  // กันไม่ให้ตัดสิทธิ์ตัวเองจนเข้าหน้านี้ไม่ได้อีก
  if (isSelf && nextRole !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'ลดสิทธิ์ของตัวเองไม่ได้' }, { status: 400 })
  }
  if (isSelf && nextStatus === 'SUSPENDED') {
    return NextResponse.json({ error: 'ระงับบัญชีตัวเองไม่ได้' }, { status: 400 })
  }

  // ต้องเหลือ SUPER_ADMIN ที่ใช้งานได้อย่างน้อย 1 คนเสมอ
  const losingSuperAdmin =
    target.role === 'SUPER_ADMIN' &&
    target.status === 'ACTIVE' &&
    (nextRole !== 'SUPER_ADMIN' || nextStatus !== 'ACTIVE')

  if (losingSuperAdmin && (await countActiveSuperAdmins(target.id)) === 0) {
    return NextResponse.json(
      { error: 'ต้องมี SUPER_ADMIN ที่ใช้งานได้อย่างน้อย 1 คน' },
      { status: 400 }
    )
  }

  const user = await prisma.admin.update({
    where: { id },
    data: { name: nextName, role: nextRole, status: nextStatus },
    select: SAFE_SELECT,
  })

  // แยก action ของการระงับ/คืนสิทธิ์ออกจากการแก้ข้อมูลทั่วไป เวลาไล่ประวัติจะอ่านง่ายกว่า
  const action =
    nextStatus !== target.status
      ? nextStatus === 'SUSPENDED'
        ? 'SUSPEND_USER'
        : 'ACTIVATE_USER'
      : 'UPDATE_USER'

  const changes: Record<string, unknown> = {}
  if (nextName !== target.name) changes.name = { from: target.name, to: nextName }
  if (nextRole !== target.role) changes.role = { from: target.role, to: nextRole }
  if (nextStatus !== target.status) changes.status = { from: target.status, to: nextStatus }

  await writeAdminAudit({
    actorId: guard.actorId,
    actorUsername: guard.actorUsername,
    action,
    targetId: target.id,
    targetUsername: target.username,
    detail: changes,
    ip: clientIp(request),
  })

  return NextResponse.json({ user })
}

/**
 * DELETE /api/admin/users/[id] — ลบแบบ soft delete
 *
 * เก็บแถวไว้เพราะ created_by ของบัญชีอื่นและประวัติการใช้งานยังอ้างถึงบัญชีนี้
 * บัญชีที่ลบแล้วล็อกอินไม่ได้ เพราะ authorize() เช็ก deleted_at อยู่
 */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return guard.response

  const { id } = await params

  const target = await prisma.admin.findUnique({ where: { id } })
  if (!target || target.deleted_at) {
    return NextResponse.json({ error: 'ไม่พบผู้ใช้' }, { status: 404 })
  }
  if (target.id === guard.actorId) {
    return NextResponse.json({ error: 'ลบบัญชีตัวเองไม่ได้' }, { status: 400 })
  }
  if (
    target.role === 'SUPER_ADMIN' &&
    target.status === 'ACTIVE' &&
    (await countActiveSuperAdmins(target.id)) === 0
  ) {
    return NextResponse.json(
      { error: 'ต้องมี SUPER_ADMIN ที่ใช้งานได้อย่างน้อย 1 คน' },
      { status: 400 }
    )
  }

  await prisma.admin.update({
    where: { id },
    data: { deleted_at: new Date(), status: 'SUSPENDED' },
  })

  await writeAdminAudit({
    actorId: guard.actorId,
    actorUsername: guard.actorUsername,
    action: 'DELETE_USER',
    targetId: target.id,
    targetUsername: target.username,
    ip: clientIp(request),
  })

  return NextResponse.json({ success: true })
}
