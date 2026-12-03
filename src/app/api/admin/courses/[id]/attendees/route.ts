import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { generateCertificateNo, maskNationalId } from '@/lib/utils'
import { getTrainingStatus, hasCompletedAllMandatory } from '@/lib/training-status'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/courses/[id]/attendees?page=&limit=&search=
 *
 * รายชื่อผู้เข้าอบรมของหลักสูตร — แบ่งหน้าและค้นหาที่ฐานข้อมูล
 * เลขบัตรถูกมาสก์ก่อนส่งออก ค่าเต็มไม่ออกจากเซิร์ฟเวอร์
 * (ค้นหายังพิมพ์เลขบัตรเต็มได้ เพราะค้นก่อนมาสก์)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (session?.user?.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id: courseId } = await params
  const searchParams = request.nextUrl.searchParams
  const search = searchParams.get('search')?.trim() || ''
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '10', 10) || 10))

  const where: Prisma.CourseAttemptWhereInput = {
    course_id: courseId,
    ...(search
      ? {
          driver: {
            OR: [
              { full_name: { contains: search, mode: 'insensitive' } },
              { national_id: { contains: search } },
            ],
          },
        }
      : {}),
  }

  const [course, attempts, total] = await Promise.all([
    prisma.course.findUnique({ where: { id: courseId }, select: { id: true, title: true } }),
    prisma.courseAttempt.findMany({
      where,
      select: {
        id: true,
        passed: true,
        score: true,
        completed_at: true,
        created_at: true,
        driver: { select: { id: true, full_name: true, national_id: true } },
      },
      orderBy: { created_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.courseAttempt.count({ where }),
  ])

  if (!course) {
    return NextResponse.json({ error: 'ไม่พบหลักสูตร' }, { status: 404 })
  }

  const attendees = attempts.map(({ driver, ...rest }) => ({
    ...rest,
    driver: {
      id: driver.id,
      full_name: driver.full_name,
      national_id_masked: maskNationalId(driver.national_id),
    },
  }))

  return NextResponse.json(
    {
      course,
      attendees,
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (session?.user?.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id: courseId } = await params
  const { driver_id, passed } = await request.json()

  try {
    const attempt = await prisma.courseAttempt.findFirst({
      where: { driver_id, course_id: courseId }
    })
    
    if (attempt) {
      await prisma.courseAttempt.update({
        where: { id: attempt.id },
        data: { passed, completed_at: passed ? new Date() : null }
      })
    } else {
      await prisma.courseAttempt.create({
        data: { driver_id, course_id: courseId, passed, score: passed ? 100 : 0, completed_at: passed ? new Date() : null }
      })
    }
    
    if (passed) {
      const trainingStatus = await getTrainingStatus(driver_id)

      if (trainingStatus && hasCompletedAllMandatory(trainingStatus)) {
        if (!trainingStatus.certificate) {
          await prisma.certificate.create({
            data: { certificate_no: generateCertificateNo(), driver_id, score: 100 }
          })
        }
        await prisma.driver.update({
          where: { id: driver_id },
          data: { onboarding_status: 'PASSED' }
        })
      } else {
        await prisma.driver.update({
          where: { id: driver_id },
          data: { onboarding_status: 'WATCHING' }
        })
      }
    } else {
      await prisma.driver.update({
        where: { id: driver_id },
        data: { onboarding_status: 'WATCHING' }
      })
    }
    
    return NextResponse.json({ success: true, passed })
  } catch (err) {
    console.error('[admin/courses/:id/attendees] อัปเดตสถานะไม่สำเร็จ:', err)
    return NextResponse.json({ error: 'อัปเดตสถานะผู้เข้าอบรมไม่สำเร็จ' }, { status: 500 })
  }
}
