import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/** รายชื่อโครงการที่มีอยู่จริงในข้อมูลคนขับ — ใช้เป็นตัวเลือกในฟอร์มหลักสูตร */
export async function GET() {
  try {
    const rows = await prisma.driver.findMany({
      where: { project_type: { not: null } },
      select: { project_type: true },
      distinct: ['project_type'],
      orderBy: { project_type: 'asc' },
    })

    // ตัดช่องว่างหัวท้ายและรวมตัวที่ต่างกันแค่ตัวพิมพ์เข้าด้วยกัน
    const seen = new Set<string>()
    const projectTypes: string[] = []
    for (const row of rows) {
      const value = row.project_type?.trim()
      if (!value) continue
      const key = value.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      projectTypes.push(value)
    }

    return NextResponse.json({ projectTypes })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
