import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const video = await prisma.video.findFirst({ where: { is_active: true } })
  if (!video) {
    return NextResponse.json({})
  }

  const progress = await prisma.videoProgress.findUnique({
    where: {
      driver_id_video_id: {
        driver_id: session.user.id,
        video_id: video.id,
      },
    },
  })

  return NextResponse.json(progress || { max_watched_time: 0, total_duration: 0, completed: false, last_position: 0 })
}

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()

  const video = await prisma.video.findFirst({ where: { is_active: true } })
  if (!video) {
    return NextResponse.json({ error: 'No active video' }, { status: 404 })
  }

  const existing = await prisma.videoProgress.findUnique({
    where: { driver_id_video_id: { driver_id: session.user.id, video_id: video.id } },
  })

  const duration = Number(body.total_duration) || 0
  const incomingWatched = Number(body.max_watched_time) || 0
  const lastPosition = Math.max(Number(body.last_position) || 0, 0)

  // เวลาที่ดูต้องไม่ถอยหลังและไม่เกินความยาววิดีโอ
  const watched = Math.min(
    Math.max(incomingWatched, existing?.max_watched_time ?? 0),
    duration > 0 ? duration : incomingWatched
  )

  // ห้ามเชื่อ completed ที่ client ส่งมา ต้องคำนวณเองจากสัดส่วนที่ดู
  // เส้นทางนี้ (หน้าอบรมแบบเก่า /dashboard/training) เคยรับ completed ตรง ๆ
  // ส่ง {"completed": true} ครั้งเดียวจึงปลดล็อกแบบทดสอบได้โดยไม่ต้องเปิดวิดีโอ
  // ใช้เกณฑ์เดียวกับขั้นตอนวิดีโอในหลักสูตร
  const requiredPercent = video.required_watch_percentage || 95
  const watchedPercent = duration > 0 ? (watched / duration) * 100 : 0
  const isCompleted = (existing?.completed ?? false) || watchedPercent >= requiredPercent

  const progress = await prisma.videoProgress.upsert({
    where: {
      driver_id_video_id: {
        driver_id: session.user.id,
        video_id: video.id,
      },
    },
    update: {
      max_watched_time: watched,
      total_duration: duration || undefined,
      completed: isCompleted,
      last_position: lastPosition,
    },
    create: {
      driver_id: session.user.id,
      video_id: video.id,
      max_watched_time: watched,
      total_duration: duration,
      completed: isCompleted,
      last_position: lastPosition,
    },
  })

  // Update onboarding status
  if (isCompleted) {
    await prisma.driver.updateMany({
      where: { id: session.user.id, onboarding_status: 'NOT_STARTED' },
      data: { onboarding_status: 'WATCHING' },
    })
  }

  return NextResponse.json({
    ...progress,
    required_percent: requiredPercent,
    watched_percent: Math.round(watchedPercent),
  })
}
