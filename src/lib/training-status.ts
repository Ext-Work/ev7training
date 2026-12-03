import { prisma } from '@/lib/prisma'

/**
 * Single source of truth for "คนขับผ่านการอบรมหรือยัง"
 *
 * ใช้ร่วมกันระหว่าง external API, การออก certificate ตอนเรียนจบ
 * และการ mark ผ่านเองจากหน้า admin — เพื่อไม่ให้ตรรกะแตกกัน
 */

export type TrainingStatus =
  | 'PASSED'              // ผ่านครบทุกหลักสูตรบังคับ + มี certificate VALID
  | 'IN_PROGRESS'         // เริ่มแล้วแต่ยังไม่ครบ
  | 'NOT_STARTED'         // ยังไม่เริ่มเลย
  | 'REVOKED'             // เคยผ่านแต่ certificate ถูกเพิกถอน
  | 'NO_COURSE_ASSIGNED'  // ไม่มีหลักสูตรบังคับที่ตรงกับรุ่นรถ/โครงการของคนขับ

export interface DriverRef {
  id: string
  car_model: string | null
  project_type: string | null
}

/** หลักสูตรเท่าที่ต้องใช้ตัดสินว่าใช้กับคนขับคนไหน */
export interface CourseTarget {
  target_car_model: string | null
  target_project_type: string | null
}

export interface TrainingStatusResult {
  driver_id: string
  status: TrainingStatus
  passed: boolean
  passed_at: Date | null
  score: number | null
  certificate: {
    certificate_no: string
    status: 'VALID' | 'REVOKED'
    issued_at: Date
    revoked_at: Date | null
    revoked_reason: string | null
  } | null
  courses: {
    required_total: number
    passed_count: number
    pending: { id: string; title: string }[]
  }
}

/**
 * เทียบค่าของคนขับกับรายการเป้าหมายของหลักสูตร
 *
 * เป้าหมายเก็บเป็น string คั่นด้วย comma — ว่าง = ใช้กับทุกคน
 * เทียบแบบตัดช่องว่างหัวท้ายและไม่สนตัวพิมพ์ เพราะค่าทั้งสองฝั่งมาจากการพิมพ์มือ
 * (admin กรอกในฟอร์มหลักสูตร) และจากระบบภายนอก/ไฟล์ Excel ซึ่งมักมีช่องว่างติดมา
 */
function matchesTarget(target: string | null, value: string | null): boolean {
  if (!target) return true
  const targets = target
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
  if (targets.length === 0) return true
  const normalized = value?.trim().toLowerCase()
  return normalized ? targets.includes(normalized) : false
}

/**
 * จัดรูปค่าเป้าหมายก่อนบันทึก — ตัดช่องว่างหัวท้ายของแต่ละตัว ทิ้งตัวว่างและตัวซ้ำ
 * คืน null เมื่อไม่เหลืออะไร เพื่อให้ "ไม่จำกัด" เก็บเป็น null เสมอ ไม่ใช่สตริงว่าง
 */
export function normalizeTargetList(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const seen = new Set<string>()
  const items: string[] = []
  for (const raw of value.split(',')) {
    const item = raw.trim()
    if (!item) continue
    const key = item.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    items.push(item)
  }
  return items.length > 0 ? items.join(',') : null
}

/** หลักสูตรนี้ตรงกับรุ่นรถของคนขับไหม — ว่าง = ทุกรุ่น */
export function matchesCarModel(targetCarModel: string | null, carModel: string | null): boolean {
  return matchesTarget(targetCarModel, carModel)
}

/** หลักสูตรนี้ตรงกับโครงการของคนขับไหม — ว่าง = ทุกโครงการ */
export function matchesProjectType(
  targetProjectType: string | null,
  projectType: string | null
): boolean {
  return matchesTarget(targetProjectType, projectType)
}

/**
 * หลักสูตรนี้ใช้กับคนขับคนนี้ไหม
 *
 * ต้องตรงทั้งรุ่นรถและโครงการ (AND) — ช่องไหนเว้นว่างไว้ถือว่าไม่จำกัดช่องนั้น
 * หลักสูตรที่ไม่ระบุทั้งสองช่องจึงยังใช้กับคนขับทุกคนเหมือนเดิม
 */
export function courseMatchesDriver(
  course: CourseTarget,
  driver: { car_model: string | null; project_type: string | null }
): boolean {
  return (
    matchesCarModel(course.target_car_model, driver.car_model) &&
    matchesProjectType(course.target_project_type, driver.project_type)
  )
}

/**
 * ผ่านหลักสูตรบังคับครบทุกตัวแล้วหรือยัง (ยังไม่สนใจว่ามี certificate หรือไม่)
 *
 * ให้ผลเหมือน `mandatoryCourses.every(...)` ของโค้ดเดิมทุกประการ รวมถึงกรณี
 * ที่ไม่มีหลักสูตรบังคับตรงรุ่นรถ/โครงการเลย ซึ่ง .every() บน array ว่างคืน true
 * — ห้ามเพิ่มเงื่อนไข required_total > 0 ตรงนี้ เพราะจะเปลี่ยนเกณฑ์การออก
 * certificate ของระบบเดิม (สถานะ NO_COURSE_ASSIGNED ที่ API รายงาน
 * คำนวณแยกใน getTrainingStatusMany ไม่เกี่ยวกับฟังก์ชันนี้)
 */
export function hasCompletedAllMandatory(result: TrainingStatusResult): boolean {
  return result.courses.pending.length === 0
}

/**
 * คำนวณสถานะการอบรมของคนขับหลายคนพร้อมกัน — 4 query ไม่ว่าจะกี่คน
 */
export async function getTrainingStatusMany(
  drivers: DriverRef[]
): Promise<Map<string, TrainingStatusResult>> {
  const results = new Map<string, TrainingStatusResult>()
  if (drivers.length === 0) return results

  const driverIds = drivers.map(d => d.id)

  const [mandatoryCourses, attempts, certificates, startedProgress] = await Promise.all([
    prisma.course.findMany({
      where: { is_active: true, is_mandatory: true },
      select: { id: true, title: true, target_car_model: true, target_project_type: true },
      orderBy: { order_num: 'asc' },
    }),
    prisma.courseAttempt.findMany({
      where: { driver_id: { in: driverIds } },
      select: { driver_id: true, course_id: true, passed: true },
    }),
    prisma.certificate.findMany({
      where: { driver_id: { in: driverIds } },
      orderBy: { issued_at: 'desc' },
      select: {
        driver_id: true,
        certificate_no: true,
        status: true,
        issued_at: true,
        revoked_at: true,
        revoked_reason: true,
        score: true,
      },
    }),
    // groupBy ให้ Postgres รวมผลให้ (distinct ของ Prisma จะดึงทุกแถวมา dedupe ในหน่วยความจำ)
    prisma.courseStepProgress.groupBy({
      by: ['driver_id'],
      where: { driver_id: { in: driverIds } },
    }),
  ])

  // ใบล่าสุดของแต่ละคน (query เรียง issued_at desc ไว้แล้ว → ตัวแรกที่เจอคือล่าสุด)
  const latestCert = new Map<string, (typeof certificates)[number]>()
  for (const cert of certificates) {
    if (!latestCert.has(cert.driver_id)) latestCert.set(cert.driver_id, cert)
  }

  const attemptsByDriver = new Map<string, typeof attempts>()
  for (const attempt of attempts) {
    const list = attemptsByDriver.get(attempt.driver_id)
    if (list) list.push(attempt)
    else attemptsByDriver.set(attempt.driver_id, [attempt])
  }

  const hasStepProgress = new Set(startedProgress.map(p => p.driver_id))

  for (const driver of drivers) {
    const mandatory = mandatoryCourses.filter(c => courseMatchesDriver(c, driver))
    const driverAttempts = attemptsByDriver.get(driver.id) ?? []
    const passedCourseIds = new Set(driverAttempts.filter(a => a.passed).map(a => a.course_id))
    const pending = mandatory
      .filter(c => !passedCourseIds.has(c.id))
      .map(c => ({ id: c.id, title: c.title }))

    const cert = latestCert.get(driver.id) ?? null
    const validCert = cert && cert.status === 'VALID' ? cert : null
    const started = driverAttempts.length > 0 || hasStepProgress.has(driver.id)

    let status: TrainingStatus
    if (mandatory.length === 0) {
      status = 'NO_COURSE_ASSIGNED'
    } else if (cert && !validCert) {
      status = 'REVOKED'
    } else if (pending.length === 0 && validCert) {
      status = 'PASSED'
    } else if (started) {
      status = 'IN_PROGRESS'
    } else {
      status = 'NOT_STARTED'
    }

    results.set(driver.id, {
      driver_id: driver.id,
      status,
      passed: status === 'PASSED',
      passed_at: status === 'PASSED' && validCert ? validCert.issued_at : null,
      score: validCert ? validCert.score : null,
      certificate: cert
        ? {
            certificate_no: cert.certificate_no,
            status: cert.status,
            issued_at: cert.issued_at,
            revoked_at: cert.revoked_at,
            revoked_reason: cert.revoked_reason,
          }
        : null,
      courses: {
        required_total: mandatory.length,
        passed_count: mandatory.length - pending.length,
        pending,
      },
    })
  }

  return results
}

/** คำนวณสถานะของคนขับคนเดียว — คืน null ถ้าไม่พบคนขับ */
export async function getTrainingStatus(driverId: string): Promise<TrainingStatusResult | null> {
  const driver = await prisma.driver.findUnique({
    where: { id: driverId },
    select: { id: true, car_model: true, project_type: true },
  })
  if (!driver) return null

  const results = await getTrainingStatusMany([driver])
  return results.get(driver.id) ?? null
}
