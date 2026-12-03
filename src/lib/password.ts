/*
 * ตัวสุ่มและตัวตรวจรหัสผ่าน — ใช้ได้ทั้งฝั่ง server และ browser
 *
 * ใช้ Web Crypto (globalThis.crypto) ไม่ใช่ node:crypto เพื่อให้ไฟล์นี้ import
 * จากหน้าเว็บได้ด้วย กฎจะได้มีชุดเดียวทั้งสองฝั่ง ไม่ต้องคอยไล่แก้ให้ตรงกัน
 */

/** ตัดตัวที่สับสนเวลาอ่านออก (0 O o / 1 l I) เพราะรหัสที่สุ่มต้องอ่านจากจอแล้วพิมพ์ต่อ */
const LOWER = 'abcdefghijkmnopqrstuvwxyz'
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const DIGIT = '23456789'
const SYMBOL = '!@#$%^&*?-_='
const ALL = LOWER + UPPER + DIGIT + SYMBOL

export const GENERATED_PASSWORD_LENGTH = 16
export const PASSWORD_MIN_LENGTH = 12

/** ข้อความเกณฑ์รหัสผ่าน แสดงให้ผู้ใช้เห็นในหน้าเปลี่ยนรหัส */
export const PASSWORD_RULES = [
  `ความยาวอย่างน้อย ${PASSWORD_MIN_LENGTH} ตัวอักษร (แนะนำ 16 ตัว)`,
  'ผสมตัวพิมพ์ใหญ่ (A-Z) ตัวพิมพ์เล็ก (a-z) ตัวเลข (0-9) และสัญลักษณ์ เช่น !@#$%^&*',
  'ต้องไม่มีชื่อผู้ใช้ของคุณอยู่ในรหัสผ่าน',
  'ต้องไม่ซ้ำกับรหัสผ่านปัจจุบัน',
]

/** สุ่มเลข 0..max-1 แบบไม่เอนเอียง — ตัดค่าที่ทำให้ modulo เพี้ยนทิ้งแล้วสุ่มใหม่ */
function randomIndex(max: number): number {
  const limit = Math.floor(256 / max) * max
  const buf = new Uint8Array(1)
  let value: number
  do {
    globalThis.crypto.getRandomValues(buf)
    value = buf[0]
  } while (value >= limit)
  return value % max
}

function pick(chars: string): string {
  return chars[randomIndex(chars.length)]
}

/**
 * สุ่มรหัสผ่านที่แข็งแรง — การันตีว่ามีครบทั้ง 4 ประเภทอย่างละอย่างน้อย 1 ตัว
 * แล้วสลับตำแหน่งแบบ Fisher-Yates เพื่อไม่ให้ 4 ตัวแรกเดาประเภทได้
 */
export function generateStrongPassword(length: number = GENERATED_PASSWORD_LENGTH): string {
  const size = Math.max(PASSWORD_MIN_LENGTH, length)
  const chars = [pick(LOWER), pick(UPPER), pick(DIGIT), pick(SYMBOL)]

  while (chars.length < size) chars.push(pick(ALL))

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }

  return chars.join('')
}

/**
 * ตรวจรหัสผ่านตามเกณฑ์ — คืนข้อความบอกสาเหตุ หรือ null ถ้าผ่าน
 *
 * ต้องเรียกทั้งฝั่งหน้าเว็บ (ให้ผู้ใช้รู้ทันทีก่อนกดส่ง) และฝั่ง API
 * (เพราะหน้าเว็บถูกข้ามได้ด้วยการยิง API ตรง ๆ)
 */
export function validatePassword(password: string, username?: string | null): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `รหัสผ่านต้องยาวอย่างน้อย ${PASSWORD_MIN_LENGTH} ตัวอักษร`
  }
  if (!/[a-z]/.test(password)) return 'ต้องมีตัวอักษรพิมพ์เล็ก (a-z) อย่างน้อย 1 ตัว'
  if (!/[A-Z]/.test(password)) return 'ต้องมีตัวอักษรพิมพ์ใหญ่ (A-Z) อย่างน้อย 1 ตัว'
  if (!/[0-9]/.test(password)) return 'ต้องมีตัวเลข (0-9) อย่างน้อย 1 ตัว'
  if (!/[^a-zA-Z0-9]/.test(password)) return 'ต้องมีสัญลักษณ์ เช่น !@#$%^&* อย่างน้อย 1 ตัว'

  // ชื่อผู้ใช้สั้นมาก ๆ เช่น "ab" จะไปชนกับรหัสปกติโดยไม่ตั้งใจ จึงเช็กเฉพาะที่ยาวพอ
  if (username && username.length >= 3 && password.toLowerCase().includes(username.toLowerCase())) {
    return 'รหัสผ่านต้องไม่มีชื่อผู้ใช้ของคุณอยู่ข้างใน'
  }

  return null
}
