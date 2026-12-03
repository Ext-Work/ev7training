import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { maskNationalId, maskPhone } from '@/lib/utils'

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const search = searchParams.get('search') || ''
  const status = searchParams.get('status') || ''
  const page = parseInt(searchParams.get('page') || '1')
  const limit = parseInt(searchParams.get('limit') || '10')

  const where: Record<string, unknown> = {}

  if (search) {
    where.OR = [
      { full_name: { contains: search, mode: 'insensitive' } },
      { national_id: { contains: search } },
      { case_id: { contains: search, mode: 'insensitive' } },
    ]
  }

  if (status && status !== 'all') {
    where.onboarding_status = status
  }

  const [drivers, total] = await Promise.all([
    prisma.driver.findMany({
      where: where as any,
      orderBy: { created_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        case_id: true,
        full_name: true,
        national_id: true,
        phone: true,
        car_model: true,
        project_type: true,
        status: true,
        onboarding_status: true,
        created_at: true,
      },
    }),
    prisma.driver.count({ where: where as any })
  ])

  const totalPages = Math.ceil(total / limit)

  // ปิดข้อมูลอ่อนไหวตั้งแต่ฝั่ง server — ค่าเต็มไม่ออกไปอยู่ใน response ให้เปิดดูใน DevTools ได้
  // ถ้าต้องใช้ค่าเต็ม (ฟอร์มแก้ไข) ให้เรียก GET /api/admin/drivers/[id]/full แยกต่างหาก
  // การค้นหายังใช้เลขบัตรเต็มได้ตามปกติ เพราะค้นที่ฐานข้อมูลก่อนจะมาสก์
  const safeDrivers = drivers.map(({ national_id, phone, ...rest }) => ({
    ...rest,
    national_id_masked: maskNationalId(national_id),
    phone_masked: maskPhone(phone),
  }))

  return NextResponse.json({ drivers: safeDrivers, pagination: { total, page, limit, totalPages } })
}

export async function POST(request: NextRequest) {
  const body = await request.json()
  const { full_name, national_id, date_of_birth, phone, project_type, case_id, car_model } = body

  if (!full_name || !national_id || !date_of_birth) {
    return NextResponse.json({ error: 'กรุณากรอกข้อมูลให้ครบ' }, { status: 400 })
  }

  if (national_id.length !== 13) {
    return NextResponse.json({ error: 'เลขบัตรประชาชนต้องมี 13 หลัก' }, { status: 400 })
  }

  const existing = await prisma.driver.findUnique({ where: { national_id } })
  if (existing) {
    return NextResponse.json({ error: 'เลขบัตรประชาชนนี้มีในระบบแล้ว' }, { status: 400 })
  }

  const driver = await prisma.driver.create({
    data: {
      case_id: case_id || null,
      full_name,
      national_id,
      date_of_birth: new Date(date_of_birth),
      phone: phone || null,
      car_model: car_model || null,
      project_type: project_type || null,
    },
  })

  return NextResponse.json(driver, { status: 201 })
}
