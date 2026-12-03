import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

interface SuperAdminOk {
  ok: true
  /** id ของแอดมินที่กำลังเรียก ใช้กันไม่ให้ทำอะไรกับตัวเอง */
  actorId: string
  /** username ของผู้เรียก — session เก็บไว้ในช่อง email */
  actorUsername: string
}
interface SuperAdminFail {
  ok: false
  response: NextResponse
}

/**
 * อนุญาตเฉพาะ SUPER_ADMIN
 *
 * proxy.ts กั้น /api/admin/users ไว้อีกชั้นแล้ว แต่ต้องเช็กซ้ำที่ route เองด้วย
 * เพราะ proxy เป็นแค่ด่านแรก ถ้าวันหนึ่ง matcher เปลี่ยนหรือมี route ใหม่ที่ลืมใส่
 * ด่านนี้จะยังกันไว้ให้
 */
export async function requireSuperAdmin(): Promise<SuperAdminOk | SuperAdminFail> {
  const session = await auth()
  const user = session?.user as
    | { id?: string; role?: string; admin_role?: string; email?: string | null }
    | undefined

  if (!user || user.role !== 'admin') {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }
  if (user.admin_role !== 'SUPER_ADMIN') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'เฉพาะ SUPER_ADMIN เท่านั้น' }, { status: 403 }),
    }
  }
  return { ok: true, actorId: user.id!, actorUsername: user.email ?? 'unknown' }
}

/** อนุญาตแอดมินทุกระดับ — ใช้กับ route ที่ไม่ได้จำกัดเฉพาะ SUPER_ADMIN */
export async function requireAdmin(): Promise<SuperAdminOk | SuperAdminFail> {
  const session = await auth()
  const user = session?.user as { id?: string; role?: string; email?: string | null } | undefined

  if (!user || user.role !== 'admin') {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }
  return { ok: true, actorId: user.id!, actorUsername: user.email ?? 'unknown' }
}

/** จำนวน SUPER_ADMIN ที่ยังใช้งานได้ ใช้กันไม่ให้เหลือศูนย์ */
export async function countActiveSuperAdmins(excludeId?: string): Promise<number> {
  return prisma.admin.count({
    where: {
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      deleted_at: null,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  })
}
