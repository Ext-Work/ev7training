import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { generateCertificateNo } from '@/lib/utils'
import { getTrainingStatus, hasCompletedAllMandatory } from '@/lib/training-status'

// POST = save video progress, PUT = submit quiz
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; stepId: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id: courseId, stepId } = await params
  const driverId = session.user.id
  const body = await request.json()

  const step = await prisma.courseStep.findUnique({ where: { id: stepId } })
  if (!step || step.step_type !== 'VIDEO') {
    return NextResponse.json({ error: 'Invalid step' }, { status: 400 })
  }
  // ขั้นตอนต้องเป็นของหลักสูตรที่ส่งมาจริง กันการเอา stepId ของหลักสูตรอื่นมาสวม
  if (step.course_id !== courseId) {
    return NextResponse.json({ error: 'Step does not belong to this course' }, { status: 400 })
  }

  const existing = await prisma.courseStepProgress.findUnique({
    where: { driver_id_step_id: { driver_id: driverId, step_id: stepId } },
  })

  const duration = Number(body.total_duration) || 0
  const incomingWatched = Number(body.max_watched_time) || 0

  // เวลาที่ดูต้องไม่ถอยหลังและต้องไม่เกินความยาววิดีโอ
  const watched = Math.min(
    Math.max(incomingWatched, existing?.max_watched_time ?? 0),
    duration > 0 ? duration : incomingWatched
  )

  // ห้ามเชื่อ completed ที่ client ส่งมา ต้องคำนวณเองจากสัดส่วนที่ดู
  // ของเดิมรับ completed ตรง ๆ จึงส่ง {"completed": true} ครั้งเดียวก็ผ่านทั้งขั้นตอน
  // โดยไม่ต้องเปิดวิดีโอเลย แล้วไหลไปออกใบรับรองต่อ
  const requiredPercent = step.video_required_percentage ?? 95
  const watchedPercent = duration > 0 ? (watched / duration) * 100 : 0
  const isCompleted = (existing?.completed ?? false) || watchedPercent >= requiredPercent

  const progress = await prisma.courseStepProgress.upsert({
    where: {
      driver_id_step_id: { driver_id: driverId, step_id: stepId },
    },
    create: {
      driver_id: driverId,
      step_id: stepId,
      max_watched_time: watched,
      total_duration: duration,
      completed: isCompleted,
    },
    update: {
      max_watched_time: watched,
      total_duration: duration || undefined,
      completed: isCompleted,
    },
  })

  // Track that the driver has started the course
  const existingAttempt = await prisma.courseAttempt.findFirst({
    where: { driver_id: driverId, course_id: courseId }
  })
  if (!existingAttempt) {
    await prisma.courseAttempt.create({
      data: { driver_id: driverId, course_id: courseId, passed: false, score: 0 }
    })
  }

  // Update driver status to WATCHING if they just started
  await prisma.driver.updateMany({
    where: { id: driverId, onboarding_status: 'NOT_STARTED' },
    data: { onboarding_status: 'WATCHING' }
  })

  if (isCompleted) {
    await checkCourseCompletion(courseId, driverId, 100)
  }

  return NextResponse.json({ ...progress, required_percent: requiredPercent, watched_percent: Math.round(watchedPercent) })
}

// PUT = submit quiz answers
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; stepId: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id: courseId, stepId } = await params
  const driverId = session.user.id
  const body = await request.json()
  const { answers } = body // { questionId: selectedIndex }

  if (!answers || typeof answers !== 'object') {
    return NextResponse.json({ error: 'Invalid answers' }, { status: 400 })
  }

  const step = await prisma.courseStep.findUnique({ where: { id: stepId } })
  if (!step || step.step_type !== 'QUIZ') {
    return NextResponse.json({ error: 'Invalid step' }, { status: 400 })
  }
  if (step.course_id !== courseId) {
    return NextResponse.json({ error: 'Step does not belong to this course' }, { status: 400 })
  }

  // ชุดข้อสอบของขั้นตอนนี้ตัดสินจากฝั่ง server เท่านั้น
  //
  // ของเดิมใช้ Object.keys(answers) ที่ client ส่งมาเป็นทั้งตัวตั้งและตัวหาร
  // ส่งคำตอบมาข้อเดียวที่ตอบถูกจึงได้ 100% ทันที และยังส่ง id ของข้อที่ไม่ได้
  // อยู่ในแบบทดสอบนี้มาได้ด้วย
  const assignedIds: string[] = Array.isArray(step.question_ids)
    ? (step.question_ids as string[])
    : typeof step.question_ids === 'string'
      ? JSON.parse(step.question_ids)
      : []

  if (assignedIds.length === 0) {
    return NextResponse.json({ error: 'แบบทดสอบนี้ยังไม่ได้กำหนดข้อสอบ' }, { status: 400 })
  }

  // นับเฉพาะข้อที่ยังเปิดใช้งาน เพราะหน้าเว็บก็ได้รับเฉพาะข้อที่ active เหมือนกัน
  // ถ้าหารด้วย assignedIds.length ตรง ๆ คนที่ตอบครบทุกข้อที่เห็นจะสอบตกทันที
  // เมื่อแอดมินปิดใช้งานข้อสอบบางข้อ
  const questions = await prisma.question.findMany({
    where: { id: { in: assignedIds }, is_active: true },
  })

  if (questions.length === 0) {
    return NextResponse.json({ error: 'ไม่พบข้อสอบที่เปิดใช้งานสำหรับแบบทดสอบนี้' }, { status: 400 })
  }

  const answeredAssigned = questions.filter(q => answers[q.id] !== undefined)
  if (answeredAssigned.length < questions.length) {
    return NextResponse.json(
      { error: `ต้องตอบให้ครบทุกข้อ (ตอบแล้ว ${answeredAssigned.length} จาก ${questions.length} ข้อ)` },
      { status: 400 }
    )
  }

  let correct = 0
  const detailedAnswers = questions.map(q => {
    const selected = answers[q.id]
    const isCorrect = selected === q.correct_answer
    if (isCorrect) correct++
    return {
      question_id: q.id,
      selected,
      correct: q.correct_answer,
      is_correct: isCorrect,
    }
  })

  const score = (correct / questions.length) * 100
  
  // get course to find its pass_score
  const course = await prisma.course.findUnique({ where: { id: courseId } })
  const coursePassScore = course?.pass_score || 80
  const passed = score >= coursePassScore

  // Save progress
  await prisma.courseStepProgress.upsert({
    where: {
      driver_id_step_id: { driver_id: driverId, step_id: stepId },
    },
    create: {
      driver_id: driverId,
      step_id: stepId,
      completed: passed,
      score,
    },
    update: {
      completed: passed,
      score,
    },
  })

  const existingAttempts = await prisma.quizAttempt.count({ where: { driver_id: driverId } })
  await prisma.quizAttempt.create({
    data: {
      driver_id: driverId,
      score,
      passed,
      attempt_no: existingAttempts + 1,
      answers: detailedAnswers,
    },
  })

  // Track that the driver has started the course (in case it wasn't tracked)
  const existingAttempt2 = await prisma.courseAttempt.findFirst({
    where: { driver_id: driverId, course_id: courseId }
  })
  if (!existingAttempt2) {
    await prisma.courseAttempt.create({
      data: { driver_id: driverId, course_id: courseId, passed: false, score: 0 }
    })
  }

  // Update driver status to WATCHING if they just started
  await prisma.driver.updateMany({
    where: { id: driverId, onboarding_status: 'NOT_STARTED' },
    data: { onboarding_status: 'WATCHING' }
  })

  if (passed) {
    await checkCourseCompletion(courseId, driverId, score)
  }

  return NextResponse.json({
    score,
    passed,
    answers: detailedAnswers,
    total: questions.length,
    correct,
  })
}

// Check and generate certificate if all required steps are completed
async function checkCourseCompletion(courseId: string, driverId: string, finalScore: number) {
  // Get all required steps for the course
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: { steps: { where: { is_required: true } } }
  })
  
  if (!course || course.steps.length === 0) return false

  // Get driver's completed steps
  const progressList = await prisma.courseStepProgress.findMany({
    where: { 
      driver_id: driverId, 
      step_id: { in: course.steps.map(s => s.id) }, 
      completed: true 
    }
  })

  // Has completed all required steps?
  if (progressList.length >= course.steps.length) {
    // 1. Mark course attempt as passed
    const existingAttempt = await prisma.courseAttempt.findFirst({
      where: { driver_id: driverId, course_id: courseId }
    })
    
    if (existingAttempt) {
      await prisma.courseAttempt.update({
        where: { id: existingAttempt.id },
        data: { passed: true, score: finalScore, completed_at: new Date() }
      })
    } else {
      await prisma.courseAttempt.create({
        data: {
          driver_id: driverId,
          course_id: courseId,
          passed: true,
          score: finalScore,
          completed_at: new Date(),
        }
      })
    }
    
    // Check if the driver has passed all mandatory courses relevant to them
    const trainingStatus = await getTrainingStatus(driverId)

    if (trainingStatus && hasCompletedAllMandatory(trainingStatus)) {
      // 2. Generate certificate if not exists
      if (!trainingStatus.certificate) {
        const certNo = generateCertificateNo()
        await prisma.certificate.create({
          data: {
            certificate_no: certNo,
            driver_id: driverId,
            score: finalScore,
          }
        })
        
        // Update driver status
        await prisma.driver.update({
          where: { id: driverId },
          data: { onboarding_status: 'PASSED' }
        })
      }
    }
    
    return true
  }
  return false
}
