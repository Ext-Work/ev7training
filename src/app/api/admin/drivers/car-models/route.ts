import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
  try {
    const models = await prisma.driver.findMany({
      where: { car_model: { not: null } },
      select: { car_model: true },
      distinct: ['car_model'],
    })
    const uniqueModels = models.map(m => m.car_model).filter(Boolean)
    return NextResponse.json({ models: uniqueModels })
  } catch (err) {
    // ไม่ส่งข้อความจาก Prisma กลับไปให้ client เพราะเปิดเผยชื่อโมเดลและรูป query
    console.error('[admin/drivers/car-models]', err)
    return NextResponse.json({ error: 'ดึงรายการรุ่นรถไม่สำเร็จ' }, { status: 500 })
  }
}
