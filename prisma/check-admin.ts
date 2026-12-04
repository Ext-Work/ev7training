/*
 * ตรวจว่าทำไมแอดมินล็อกอินไม่ได้
 *
 * ใช้ pg ตรง ๆ ไม่ผ่าน Prisma client โดยตั้งใจ — เพราะสาเหตุที่น่าสงสัยที่สุด
 * คือฐานข้อมูลยังไม่มีคอลัมน์ใหม่ ซึ่งจะทำให้ Prisma พังด้วยอาการเดียวกัน
 *
 * รัน:  npx tsx --env-file=.env prisma/check-admin.ts
 * หรือชี้ไปฐานข้อมูลอื่น:  DATABASE_URL='postgresql://...' npx tsx prisma/check-admin.ts
 */
import { Pool } from 'pg'

const REQUIRED_COLUMNS = [
  'status',
  'deleted_at',
  'must_change_password',
  'password_changed_at',
  'last_login_at',
  'created_by',
]

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('ไม่พบ DATABASE_URL')
    process.exit(1)
  }

  // แสดงว่ากำลังต่อไปที่ไหน แต่ปิดรหัสผ่านไว้
  console.log('ฐานข้อมูล:', url.replace(/:[^:@/]+@/, ':***@'))
  console.log('')

  const pool = new Pool({ connectionString: url })

  const cols = await pool.query<{ column_name: string }>(
    `select column_name from information_schema.columns where table_name = 'admins'`
  )
  const have = new Set(cols.rows.map(r => r.column_name))

  if (have.size === 0) {
    console.error('❌ ไม่พบตาราง admins เลย — ฐานข้อมูลนี้ยังไม่ได้ push schema')
    await pool.end()
    process.exit(1)
  }

  const missing = REQUIRED_COLUMNS.filter(c => !have.has(c))
  if (missing.length > 0) {
    console.error('❌ ตาราง admins ขาดคอลัมน์:', missing.join(', '))
    console.error('   นี่คือสาเหตุที่ล็อกอินไม่ได้ — authorize() พังตอนอ่านข้อมูล')
    console.error('   แล้วถูก catch กลืนไว้ หน้าเว็บจึงขึ้นว่ารหัสผ่านไม่ถูกต้อง')
    console.error('')
    console.error('   แก้ด้วย: npx prisma db push')
    await pool.end()
    process.exit(1)
  }
  console.log('✅ คอลัมน์ครบทุกตัว')

  const hasConfig = await pool.query(
    `select 1 from information_schema.tables where table_name = 'admin_security_config'`
  )
  console.log(
    hasConfig.rowCount
      ? '✅ มีตาราง admin_security_config'
      : '⚠️  ไม่มีตาราง admin_security_config (ไม่ทำให้ล็อกอินพัง แต่ควร push schema)'
  )
  console.log('')

  const admins = await pool.query(
    `select username, name, role, status, deleted_at, must_change_password,
            password_changed_at, last_login_at, left(password_hash, 4) as hash_prefix
     from admins order by created_at`
  )

  if (admins.rowCount === 0) {
    console.error('❌ ไม่มีบัญชีแอดมินในฐานข้อมูลนี้เลย')
    console.error('   เป็นไปได้ว่า deploy ชี้ไปคนละฐานข้อมูลกับที่เคยใช้')
    await pool.end()
    process.exit(1)
  }

  console.log(`พบบัญชีแอดมิน ${admins.rowCount} บัญชี:`)
  console.log('')

  for (const a of admins.rows) {
    const problems: string[] = []
    if (a.deleted_at) problems.push('ถูกลบไปแล้ว (deleted_at ไม่ว่าง)')
    if (a.status !== 'ACTIVE') problems.push(`status = ${a.status} ไม่ใช่ ACTIVE`)
    // bcrypt ขึ้นต้นด้วย $2a/$2b/$2y เสมอ ถ้าไม่ใช่แปลว่า hash เสียหรือเก็บเป็น plaintext
    if (!String(a.hash_prefix).startsWith('$2')) problems.push('password_hash ไม่ใช่ bcrypt')

    console.log(`  ${a.username}  (${a.name})`)
    console.log(`    role                 : ${a.role}`)
    console.log(`    status               : ${a.status}`)
    console.log(`    deleted_at           : ${a.deleted_at ?? '-'}`)
    console.log(`    must_change_password : ${a.must_change_password}`)
    console.log(`    password_changed_at  : ${a.password_changed_at ?? '-'}`)
    console.log(`    last_login_at        : ${a.last_login_at ?? '-'}`)
    if (problems.length > 0) {
      console.log(`    ❌ ล็อกอินไม่ได้เพราะ: ${problems.join(' / ')}`)
    } else if (a.must_change_password) {
      console.log('    ⚠️  ล็อกอินผ่าน แต่จะถูกบังคับไปหน้าเปลี่ยนรหัสผ่านทันที')
    } else {
      console.log('    ✅ ไม่มีอะไรขวางการล็อกอิน — ถ้ายังเข้าไม่ได้ แปลว่ารหัสผ่านไม่ตรง')
    }
    console.log('')
  }

  await pool.end()
}

main().catch(err => {
  console.error('ตรวจไม่สำเร็จ:', err)
  process.exit(1)
})
