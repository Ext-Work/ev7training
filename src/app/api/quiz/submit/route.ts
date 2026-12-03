import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { generateCertificateNo } from '@/lib/utils'

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const driverId = session.user.id
  const body = await request.json()
  const { answers } = body // { questionId: selectedIndex }

  if (!answers || typeof answers !== 'object') {
    return NextResponse.json({ error: 'Invalid answers' }, { status: 400 })
  }

  // Check eligibility
  const quizConfig = await prisma.quizConfig.findFirst()
  const existingAttempts = await prisma.quizAttempt.count({ where: { driver_id: driverId } })
  
  if (existingAttempts >= (quizConfig?.max_attempts || 3)) {
    return NextResponse.json({ error: 'Max attempts reached' }, { status: 400 })
  }

  const alreadyPassed = await prisma.quizAttempt.findFirst({
    where: { driver_id: driverId, passed: true },
  })
  if (alreadyPassed) {
    return NextResponse.json({ error: 'Already passed' }, { status: 400 })
  }

  // จำนวนข้อที่ต้องทำตัดสินจากฝั่ง server
  //
  // ของเดิมหารด้วยจำนวนข้อที่ client ส่งมา ส่งคำตอบข้อเดียวที่ถูกจึงได้ 100%
  // ที่นี่ไม่ได้เก็บไว้ว่าสุ่มข้อไหนให้ใคร จึงยึด "จำนวนข้อที่ตั้งไว้" เป็นเกณฑ์
  // แต่ต้องไม่เกินจำนวนข้อที่เปิดใช้งานจริง ไม่งั้นคนตอบครบทุกข้อที่เห็นจะสอบตกยกแผง
  const activeCount = await prisma.question.count({ where: { is_active: true } })
  const requiredCount = Math.min(quizConfig?.num_questions || 10, activeCount)

  if (requiredCount === 0) {
    return NextResponse.json({ error: 'ยังไม่มีข้อสอบที่เปิดใช้งาน' }, { status: 400 })
  }

  // นับเฉพาะคำตอบของข้อที่ยังเปิดใช้งาน
  const questions = await prisma.question.findMany({
    where: { id: { in: Object.keys(answers) }, is_active: true },
  })

  if (questions.length < requiredCount) {
    return NextResponse.json(
      { error: `ต้องตอบให้ครบทุกข้อ (ตอบแล้ว ${questions.length} จาก ${requiredCount} ข้อ)` },
      { status: 400 }
    )
  }

  // ถ้าส่งมาเกิน ใช้แค่เท่าที่ต้องทำ จะได้ไม่ถ่วงคะแนนด้วยข้อส่วนเกิน
  const scored = questions.slice(0, requiredCount)

  let correct = 0
  const detailedAnswers = scored.map(q => {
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

  const score = (correct / requiredCount) * 100
  const passed = score >= (quizConfig?.pass_score || 80)
  const attemptNo = existingAttempts + 1

  // Save attempt
  await prisma.quizAttempt.create({
    data: {
      driver_id: driverId,
      score,
      passed,
      attempt_no: attemptNo,
      answers: detailedAnswers,
    },
  })

  // If passed, generate certificate and update status
  if (passed) {
    const certNo = generateCertificateNo()
    await prisma.certificate.create({
      data: {
        certificate_no: certNo,
        driver_id: driverId,
        score,
      },
    })
    await prisma.driver.update({
      where: { id: driverId },
      data: { onboarding_status: 'PASSED' },
    })
  }

  return NextResponse.json({
    score,
    passed,
    attempt_no: attemptNo,
    answers: detailedAnswers,
  })
}
