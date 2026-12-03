import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/drivers/[id]/full
 *
 * คืนข้อมูลคนขับแบบไม่มาสก์ สำหรับเติมลงฟอร์มแก้ไขเท่านั้น
 *
 * รายการคนขับ (GET /api/admin/drivers) และหน้ารายละเอียดจะมาสก์ไว้หมด
 * ค่าเต็มจึงออกจากเซิร์ฟเวอร์เฉพาะตอนที่แอดมินกดแก้ไขจริง ๆ ไม่ใช่ทุกครั้งที่เปิดหน้า
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (session?.user?.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const driver = await prisma.driver.findUnique({
    where: { id },
    select: {
      id: true,
      case_id: true,
      full_name: true,
      national_id: true,
      date_of_birth: true,
      phone: true,
      car_model: true,
      project_type: true,
      status: true,
      onboarding_status: true,
    },
  })

  if (!driver) {
    return NextResponse.json({ error: 'ไม่พบข้อมูลคนขับ' }, { status: 404 })
  }

  return NextResponse.json({ driver }, { headers: { 'Cache-Control': 'no-store' } })
}
