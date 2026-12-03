import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { requireSuperAdmin } from '@/lib/admin-guard'
import { generateStrongPassword } from '@/lib/password'
import { writeAdminAudit, clientIp } from '@/lib/admin-audit'

export const dynamic = 'force-dynamic'

/** field ที่ปลอดภัยจะส่งออก — ห้ามมี password_hash เด็ดขาด */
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

/** GET /api/admin/users — รายชื่อผู้ใช้ แบ่งหน้าและค้นหาที่ฐานข้อมูล */
export async function GET(request: NextRequest) {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return guard.response

  const searchParams = request.nextUrl.searchParams
  const search = searchParams.get('search')?.trim() || ''
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '10', 10) || 10))

  const where: Prisma.AdminWhereInput = {
    deleted_at: null,
    ...(search
      ? {
          OR: [
            { username: { contains: search, mode: 'insensitive' } },
            { name: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  }

  const [users, total] = await Promise.all([
    prisma.admin.findMany({
      where,
      select: SAFE_SELECT,
      orderBy: [{ role: 'asc' }, { username: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.admin.count({ where }),
  ])

  return NextResponse.json(
    {
      users,
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}

/**
 * POST /api/admin/users — สร้างผู้ใช้ใหม่
 *
 * ระบบสุ่มรหัสผ่านให้เอง และส่งกลับใน response "ครั้งเดียว" เท่านั้น
 * ไม่เก็บ plaintext ลงฐานข้อมูลและไม่เขียนลง log
 */
export async function POST(request: NextRequest) {
  const guard = await requireSuperAdmin()
  if (!guard.ok) return guard.response

  const body = await request.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' }, { status: 400 })

  const username = String(body.username || '').trim().toLowerCase()
  const name = String(body.name || '').trim()
  const role = body.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN'

  if (!username || !name) {
    return NextResponse.json({ error: 'กรุณากรอกชื่อผู้ใช้และชื่อ-นามสกุล' }, { status: 400 })
  }
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return NextResponse.json(
      { error: 'ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - ความยาว 3-32 ตัว' },
      { status: 400 }
    )
  }

  // รวมบัญชีที่ soft delete ไปแล้วด้วย เพราะ username ยัง unique อยู่ในตาราง
  const existing = await prisma.admin.findUnique({ where: { username } })
  if (existing) {
    return NextResponse.json(
      {
        error: existing.deleted_at
          ? 'ชื่อผู้ใช้นี้เคยถูกใช้และถูกลบไปแล้ว กรุณาใช้ชื่ออื่น'
          : 'ชื่อผู้ใช้นี้มีในระบบแล้ว',
      },
      { status: 400 }
    )
  }

  const password = generateStrongPassword()

  const user = await prisma.admin.create({
    data: {
      username,
      name,
      role,
      password_hash: await bcrypt.hash(password, 10),
      // ตั้งเวลาจากฝั่งแอปเสมอ ไม่พึ่ง @default(now()) ของฐานข้อมูล
      // เพราะคอลัมน์เป็น timestamp without time zone และ Postgres ตั้ง TimeZone
      // เป็น Asia/Bangkok ค่าที่ DB ใส่เองจะเพี้ยนไป 7 ชั่วโมงเมื่อเทียบกับ Date.now()
      password_changed_at: new Date(),
      // บังคับให้เปลี่ยนรหัสเอง เจ้าของบัญชีจะได้เป็นคนเดียวที่รู้รหัสจริง
      must_change_password: true,
      created_by: guard.actorId,
    },
    select: SAFE_SELECT,
  })

  await writeAdminAudit({
    actorId: guard.actorId,
    actorUsername: guard.actorUsername,
    action: 'CREATE_USER',
    targetId: user.id,
    targetUsername: user.username,
    detail: { role },
    ip: clientIp(request),
  })

  return NextResponse.json({ user, password }, { status: 201 })
}
