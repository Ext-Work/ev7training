import { clsx, ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function maskNationalId(id: string): string {
  if (id.length < 4) return '****'
  return id.slice(0, 1) + '-xxxx-xxxxx-' + id.slice(-2) + '-x'
}

/**
 * ปิดเลขกลางของเบอร์โทร เหลือ 3 ตัวหน้าและ 4 ตัวท้ายไว้ยืนยันตัวตนทางโทรศัพท์
 * เบอร์ที่สั้นผิดรูปจะถูกปิดทั้งหมด เพื่อไม่ให้เผลอโชว์เลขจริง
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '-'
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 9) return 'xxx-xxx-xxxx'
  return `${digits.slice(0, 3)}-xxx-${digits.slice(-4)}`
}

/**
 * แสดงวันเกิดแค่ระดับเดือน/ปี — ซ่อน "วัน" ไว้
 *
 * สำคัญ: คนขับล็อกอินด้วย เลขบัตร + วันเดือนปีเกิด (ดู src/lib/auth.ts)
 * ถ้าโชว์วันเกิดเต็มคู่กับเลขบัตร เท่ากับโชว์รหัสผ่านของคนขับ
 */
export function maskDateOfBirth(date: Date | string | null | undefined): string {
  if (!date) return '-'
  const d = new Date(date)
  if (isNaN(d.getTime())) return '-'
  return d.toLocaleDateString('th-TH', { year: 'numeric', month: 'long' })
}

export function formatDate(date: Date | string): string {
  const d = new Date(date)
  return d.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

/** วันที่ + เวลา แบบไทย เช่น "4 ธ.ค. 2569 03:12" — ใช้กับคอลัมน์เข้าสู่ระบบล่าสุด */
export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return '-'
  const d = new Date(date)
  if (isNaN(d.getTime())) return '-'
  return d.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function generateCertificateNo(): string {
  const year = new Date().getFullYear()
  const random = Math.floor(100000 + Math.random() * 900000)
  return `EV7-${year}-${random}`
}

export function formatPercentage(value: number): string {
  return `${Math.round(value)}%`
}
