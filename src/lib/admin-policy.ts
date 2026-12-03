import { prisma } from '@/lib/prisma'

export const SECURITY_CONFIG_ID = 'default'

/**
 * ค่าความปลอดภัยของบัญชีแอดมิน — สร้างแถวตั้งต้นให้อัตโนมัติถ้ายังไม่มี
 * เก็บในฐานข้อมูลเพื่อให้ปรับนโยบายได้โดยไม่ต้อง deploy ใหม่
 */
export async function getSecurityConfig() {
  return prisma.adminSecurityConfig.upsert({
    where: { id: SECURITY_CONFIG_ID },
    update: {},
    create: { id: SECURITY_CONFIG_ID },
  })
}

/**
 * รหัสผ่านหมดอายุหรือยัง
 *
 * maxAgeDays = 0 แปลว่าไม่บังคับเปลี่ยนตามรอบ ซึ่งเป็นแนวทางที่ NIST ปัจจุบันแนะนำ
 * ค่าตั้งต้นของระบบคือ 90 วัน เพื่อให้ผ่านเกณฑ์ตรวจสอบที่ยังยึดแบบเดิม
 */
export function isPasswordExpired(passwordChangedAt: Date, maxAgeDays: number): boolean {
  if (!maxAgeDays || maxAgeDays <= 0) return false
  const ageMs = Date.now() - passwordChangedAt.getTime()
  return ageMs >= maxAgeDays * 24 * 60 * 60 * 1000
}

/** เหลืออีกกี่วันก่อนรหัสหมดอายุ — null = ไม่บังคับ */
export function daysUntilPasswordExpires(
  passwordChangedAt: Date,
  maxAgeDays: number
): number | null {
  if (!maxAgeDays || maxAgeDays <= 0) return null
  const ageDays = (Date.now() - passwordChangedAt.getTime()) / (24 * 60 * 60 * 1000)
  return Math.ceil(maxAgeDays - ageDays)
}
