import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { maskNationalId } from '@/lib/utils'

export const dynamic = 'force-dynamic'

const DRIVER_SELECT = {
  full_name: true,
  national_id: true,
  case_id: true,
  car_model: true,
  project_type: true,
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const search = searchParams.get('search')?.trim() || ''
  // all=1 — ดึงทุกแถวที่ตรงเงื่อนไขค้นหาโดยไม่ตัดหน้า ใช้ตอน export Excel
  const exportAll = searchParams.get('all') === '1'
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '10', 10) || 10))

  const where: Prisma.CertificateWhereInput = search
    ? {
        OR: [
          { certificate_no: { contains: search, mode: 'insensitive' } },
          { driver: { full_name: { contains: search, mode: 'insensitive' } } },
          { driver: { national_id: { contains: search } } },
          { driver: { case_id: { contains: search, mode: 'insensitive' } } },
        ],
      }
    : {}

  const [certificates, total] = await Promise.all([
    prisma.certificate.findMany({
      where,
      include: { driver: { select: DRIVER_SELECT } },
      orderBy: { issued_at: 'desc' },
      ...(exportAll ? {} : { skip: (page - 1) * limit, take: limit }),
    }),
    prisma.certificate.count({ where }),
  ])

  // มาสก์เลขบัตรตั้งแต่ฝั่ง server — รวมถึงรอบที่ดึงไป export Excel
  // ไฟล์ที่ export ออกไปจึงไม่มีเลขบัตรเต็มติดไปด้วย
  const safeCertificates = certificates.map(({ driver, ...rest }) => {
    const { national_id, ...driverRest } = driver
    return {
      ...rest,
      driver: { ...driverRest, national_id_masked: maskNationalId(national_id) },
    }
  })

  return NextResponse.json({
    certificates: safeCertificates,
    pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
  })
}

export async function PUT(request: NextRequest) {
  const body = await request.json()
  const { id, action, reason } = body

  if (action === 'revoke') {
    const cert = await prisma.certificate.update({
      where: { id },
      data: {
        status: 'REVOKED',
        revoked_at: new Date(),
        revoked_reason: reason || 'เพิกถอนโดยแอดมิน',
      },
    })
    return NextResponse.json(cert)
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
}
