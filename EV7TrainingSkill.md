# EV7 Training System — Skill Document

> บันทึก Business Logic, Architecture, และ Pattern ทั้งหมดของโปรเจค EV7 Training
> ใช้เป็น reference สำหรับ AI ในการพัฒนาต่อ

---

## 0. อ่านก่อนเริ่ม — กฎที่ห้ามละเมิด

กฎเหล่านี้มาจากการแก้ช่องโหว่จริงที่พิสูจน์แล้วว่าถูกโจมตีได้ ถ้าเขียนโค้ดใหม่แล้วละเมิดข้อใดข้อหนึ่ง ถือว่าโค้ดนั้นผิด

1. **ห้ามเชื่อผลการเรียน/คะแนนที่ client ส่งมา** — `completed`, จำนวนข้อสอบ, ชุดข้อสอบ ต้องคำนวณจากฝั่ง server เสมอ (ดูข้อ 6 และ 7)
2. **ห้ามส่ง `err.message` กลับไปให้ client** — ตอบข้อความกลาง ๆ แล้ว `console.error` รายละเอียดไว้ฝั่ง server (ดูข้อ 19)
3. **ห้ามมี backdoor รหัสผ่านทุกชนิด** — `PASS_FOR_ALL` และรหัสเดโมถูกถอดออกหมดแล้ว อย่าใส่กลับ
4. **ห้าม hardcode รหัสผ่านใน seed** — ใช้ `SEED_ADMIN_PASSWORD` หรือให้ระบบสุ่ม (ดูข้อ 16)
5. **ห้ามพึ่ง `proxy.ts` อย่างเดียว** — ทุก API route ต้องเช็กสิทธิ์ของตัวเองซ้ำอีกชั้น proxy เป็นแค่ด่านแรก
6. **ห้ามรัน `prisma migrate dev` โดยไม่ได้รับอนุมัติ** — ใช้ `prisma db push` สำหรับ development เท่านั้น
7. **ห้ามรัน `npm run db:seed` บนฐานข้อมูลที่มีข้อมูลจริง** — เคยทำให้ข้อสอบที่ปิดใช้งานไว้กลับมา active ทั้งหมดโดยกู้คืนไม่ได้
8. **Next.js 16 ไม่เหมือนที่เคยรู้** — API, โครงไฟล์ และ convention ต่างจากเวอร์ชันเก่า อ่าน `node_modules/next/dist/docs/` ก่อนเขียน route หรือ proxy ใหม่เสมอ

---

## 1. Tech Stack

| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router, Turbopack) | 16.2.2 |
| UI | React / React DOM | 19.2.4 |
| Language | TypeScript | ^5 |
| ORM | Prisma + `@prisma/adapter-pg` | ^7.6.0 |
| Database | PostgreSQL (ผ่าน `pg` Pool) | ^8.20.0 |
| Auth | NextAuth.js | v5 beta (^5.0.0-beta.30) |
| Hash | bcryptjs | ^3.0.3 |
| CSS | TailwindCSS v4 (CSS-first `@theme`) | ^4 |
| Icons | lucide-react | ^1.7.0 |
| Storage | S3-compatible (DigitalOcean Spaces) | @aws-sdk v3 |
| PDF | pdf-lib + @pdf-lib/fontkit | ^1.17.1 |
| QR Code | qrcode | ^1.5.4 |
| Excel | xlsx | ^0.18.5 |
| Validation | zod | ^4.3.6 |
| Runtime | Node.js 20 | - |

### จุดที่ต่างจาก Next.js รุ่นเก่า (ต้องรู้)

| เดิม | ตอนนี้ |
|---|---|
| `src/middleware.ts` | **`src/proxy.ts`** — export default ชื่อ `proxy` |
| `experimental.serverComponentsExternalPackages` | `serverExternalPackages` (ขึ้นมาระดับบนสุด) |
| `params` เป็น object | `params` เป็น **Promise** — ต้อง `const { id } = await params` |

---

## 2. Project Purpose

ระบบอบรมออนไลน์สำหรับคนขับ EV7 Taxi เชื่อมต่อกับ **ระบบสัญญา** (ระบบภายนอก) ที่ส่งข้อมูลคนขับเข้ามาและมาถามสถานะการอบรมกลับไป

ขั้นตอนของคนขับ:
1. Login ด้วยเลขบัตรประชาชน + วันเกิด
2. เรียนหลักสูตรที่ตรงกับ **รุ่นรถ** และ **โครงการ** ของตัวเอง (ดูวิดีโอ / ทำแบบทดสอบ สลับกันได้)
3. ผ่านครบทุกหลักสูตรบังคับ → รับใบ Certificate (PDF + QR Code)

---

## 3. Database Schema (Prisma)

### 3.1 Admin & Security

```prisma
model Admin {
  id            String    @id @default(cuid())
  username      String    @unique
  password_hash String
  name          String
  role          AdminRole @default(ADMIN)       // SUPER_ADMIN | ADMIN

  status               AdminStatus @default(ACTIVE)  // ACTIVE | SUSPENDED
  last_login_at        DateTime?
  password_changed_at  DateTime    @default(now())
  must_change_password Boolean     @default(false)
  created_by           String?                       // id ของ SUPER_ADMIN ที่สร้าง
  deleted_at           DateTime?                     // soft delete

  created_at DateTime @default(now())
  updated_at DateTime @updatedAt
  @@map("admins")
}

model AdminSecurityConfig {
  id                    String   @id @default("default")   // มีแถวเดียวเสมอ
  password_max_age_days Int      @default(90)              // 0 = ไม่บังคับเปลี่ยนตามรอบ
  updated_at            DateTime @updatedAt
  @@map("admin_security_config")
}

model AdminAuditLog {
  id              String   @id @default(cuid())
  actor_id        String
  actor_username  String
  action          String      // CREATE_USER | UPDATE_USER | SUSPEND_USER | ...
  target_id       String?
  target_username String?
  detail          Json?       // ห้ามใส่รหัสผ่านเด็ดขาด
  ip_address      String?
  created_at      DateTime @default(now())
  @@index([created_at])
  @@index([target_id])
  @@map("admin_audit_logs")
}

enum AdminRole   { SUPER_ADMIN  ADMIN }
enum AdminStatus { ACTIVE       SUSPENDED }
```

> **Soft delete**: การลบผู้ใช้ตั้ง `deleted_at` ไม่ได้ลบแถวจริง — ทุก query ต้องใส่ `deleted_at: null`
> **หน้าจอไม่แสดง `ip_address`** (ตามที่เจ้าของระบบขอ) แต่ยังเก็บลง DB ไว้

### 3.2 Driver

```prisma
model Driver {
  id                String           @id @default(cuid())
  case_id           String?          // เลขเคสจากระบบสัญญา
  full_name         String
  national_id       String           @unique
  date_of_birth     DateTime
  phone             String?
  car_model         String?          // รุ่นรถ — ใช้จับคู่หลักสูตร
  status            DriverStatus     @default(ACTIVE)       // ACTIVE | INACTIVE
  onboarding_status OnboardingStatus @default(NOT_STARTED)  // NOT_STARTED | WATCHING | PASSED
  project_type      String?          // โครงการ — ใช้จับคู่หลักสูตร
  created_at        DateTime         @default(now())
  updated_at        DateTime         @updatedAt
  // relations: certificates, quiz_attempts, video_progress, course_attempts, step_progresses
  @@map("drivers")
}
```

### 3.3 Course (Modular, Step-Based) + Targeting

```prisma
model Course {
  id                  String   @id @default(cuid())
  title               String
  description         String?  @db.Text
  pass_score          Int      @default(80)   // 0 = หลักสูตรให้ความรู้ ไม่ต้องสอบ
  target_car_model    String?                 // comma-separated, null = ทุกรุ่น
  target_project_type String?                 // comma-separated, null = ทุกโครงการ
  is_active           Boolean  @default(true)
  is_mandatory        Boolean  @default(true)
  order_num           Int      @default(0)
  // relations: steps, attempts
  @@map("courses")
}

model CourseStep {
  id          String   @id @default(cuid())
  course_id   String
  title       String
  step_type   StepType              // VIDEO | QUIZ
  order_num   Int      @default(0)
  is_required Boolean  @default(true)
  // VIDEO
  video_url                 String?
  video_required_percentage Int?    // default ใช้ 95 ถ้า null
  // QUIZ
  num_questions Int?
  question_ids  Json?               // array ของ Question.id — ชุดข้อสอบจริงของ step นี้
  @@index([course_id])
  @@map("course_steps")
}

model CourseStepProgress {
  id        String  @id @default(cuid())
  driver_id String
  step_id   String
  completed Boolean @default(false)
  max_watched_time Float?   // VIDEO
  total_duration   Float?   // VIDEO
  score            Float?   // QUIZ
  @@unique([driver_id, step_id])
  @@index([step_id])
  @@map("course_step_progress")
}

model CourseAttempt {
  id           String    @id @default(cuid())
  driver_id    String
  course_id    String
  passed       Boolean   @default(false)
  score        Float?
  completed_at DateTime?
  @@index([driver_id, course_id])
  @@map("course_attempts")
}
```

### 3.4 Question / Quiz / Certificate / Video

```prisma
model Question {
  id             String   @id @default(cuid())
  question_text  String
  options        Json     // ["ก","ข","ค","ง"]
  correct_answer Int      // 0-indexed
  category       String?  // autocomplete ด้วย <datalist>
  is_active      Boolean  @default(true)
  order_num      Int      @default(0)
  @@map("questions")
}

model QuizConfig {        // มีแถวเดียว — ใช้กับ flow เก่า /dashboard/quiz
  pass_score    Int @default(80)
  max_attempts  Int @default(3)
  num_questions Int @default(10)
  @@map("quiz_config")
}

model QuizAttempt {
  driver_id  String
  score      Float      // 0-100
  passed     Boolean
  attempt_no Int
  answers    Json       // [{ question_id, selected, correct, is_correct }]
  @@map("quiz_attempts")
}

model Certificate {
  certificate_no String            @unique   // EV7-{ค.ศ.}-{6 หลัก}
  driver_id      String
  score          Float
  issued_at      DateTime          @default(now())
  status         CertificateStatus @default(VALID)   // VALID | REVOKED
  revoked_at     DateTime?
  revoked_reason String?
  @@map("certificates")
}

model Video {             // วิดีโอ global ตัวเดียว — ของ flow เก่า
  required_watch_percentage Int @default(95)
  is_active                 Boolean @default(true)
  @@map("videos")
}

model VideoProgress {
  max_watched_time Float @default(0)   // anti-skip
  total_duration   Float @default(0)
  completed        Boolean @default(false)
  last_position    Float @default(0)
  @@unique([driver_id, video_id])
  @@map("video_progress")
}
```

### 3.5 ExternalApiLog

```prisma
model ExternalApiLog {
  endpoint      String
  method        String   @default("POST")
  request_body  Json      // ⚠️ เก็บ PII เต็ม ๆ ยังไม่มี retention policy
  response_body Json?
  status_code   Int
  ip_address    String?
  api_key_used  String?   // เก็บแบบ mask แล้ว
  created_count Int      @default(0)
  failed_count  Int      @default(0)
  @@index([endpoint, created_at])
  @@map("external_api_logs")
}
```

> ⚠️ **Timezone gotcha**: ทุกคอลัมน์ timestamp เป็น `timestamp without time zone` และ DB ตั้ง `TimeZone = Asia/Bangkok` ค่า default ที่ DB เขียนเอง (`@default(now())`) จึงเร็วกว่าค่าที่แอปเขียน (UTC) ประมาณ 7 ชั่วโมง **เวลาสร้างแถวที่ต้องเทียบเวลากันจริง ให้แอปเขียนค่าลงไปเอง** เช่น `password_changed_at: new Date()` อย่าปล่อยให้ DB ใส่ให้

---

## 4. Authentication & Authorization

### 4.1 Driver Login

- **Provider id**: `driver-login`
- **Field**: `national_id` + `date_of_birth` (ISO `YYYY-MM-DD`)
- หน้าเว็บรับวันเกิดเป็น **พ.ศ.** แล้วแปลงเป็น ค.ศ. ก่อนส่ง
- ปฏิเสธถ้า `driver.status === 'INACTIVE'`
- **Session role**: `"driver"` — redirect `/login` → `/dashboard`

### 4.2 Admin Login

- **Provider id**: `admin-login`
- **Field**: `username` + `password` → `bcrypt.compare` กับ `password_hash`
- ปฏิเสธถ้า `admin.deleted_at` ไม่ว่าง หรือ `admin.status !== 'ACTIVE'`
- อัปเดต `last_login_at` ทุกครั้ง (ล้มเหลวได้โดยไม่พังการล็อกอิน)
- ตั้ง `must_change_password` ถ้าถูกบังคับไว้ หรือรหัสหมดอายุตาม `AdminSecurityConfig`
- **Session role**: `"admin"` — redirect `/admin/login` → `/admin`

> 🚫 **`PASS_FOR_ALL` / master password ถูกถอดออกแล้ว** เดิมใครก็ตามที่รู้ค่านี้ล็อกอินเป็นแอดมินคนไหนก็ได้ และ flow คนขับก็เคยมีรหัสเดโมแบบเดียวกัน **ห้ามใส่กลับไม่ว่ากรณีใด**

### 4.3 Session shape

```typescript
session.user = {
  id: string
  name: string
  email: string                 // = username (admin) หรือ national_id (driver)
  role: 'admin' | 'driver'
  admin_role: 'SUPER_ADMIN' | 'ADMIN' | null
  must_change_password: boolean
}
```

JWT callback รองรับ `trigger === 'update'` เพื่อให้หน้าเปลี่ยนรหัสผ่านเคลียร์ธง `must_change_password` ได้

```typescript
// ฝั่งหน้าเว็บต้องส่งค่าไปด้วย เรียก update() เปล่า ๆ ไม่เคลียร์ธง
await update({ must_change_password: false })
```

### 4.4 NextAuth logger (อย่าแก้กลับ)

```typescript
logger: {
  error(error) {
    // ต้องดู type ก่อน name เพราะในบิลด์โปรดักชันชื่อคลาสถูกย่อเหลือตัวอักษรเดียว
    // (เจอจริงตอนทดสอบ: error.name = 'x' แต่ error.type = 'CredentialsSignin')
    const err = error as { name?: string; type?: string; code?: string } | undefined
    if (err?.type === 'CredentialsSignin' || err?.code === 'credentials' || err?.name === 'CredentialsSignin') {
      console.warn('[AUTH] เข้าสู่ระบบไม่สำเร็จ: ข้อมูลยืนยันตัวตนไม่ถูกต้อง')
      return
    }
    console.error('[AUTH]', error)
  },
  warn(code) { console.warn('[AUTH]', code) },
  debug() {},
}
```

### 4.5 `src/proxy.ts` (เดิมคือ middleware.ts)

ลำดับการตรวจสำคัญ — เรียงจากบนลงล่าง:

| ลำดับ | Path | Logic |
|---|---|---|
| 1 | `/`, `/login`, `/admin/login`, `/verify/*`, `/api/auth/*`, `/api/external/*`, `/api/verify/*`, `/_next/*`, `/favicon` | Public |
| 2 | ทุก path (ถ้า `role === 'admin'` และ `must_change_password`) | บังคับไป `/admin/change-password` — API ตอบ 403 |
| 3 | `/admin/users/*`, `/api/admin/users/*` | ต้องเป็น `SUPER_ADMIN` เท่านั้น |
| 4 | `/admin/*` | `role === 'admin'` |
| 5 | `/dashboard/*` | `role === 'driver'` |
| 6 | `/api/admin/*` | `role === 'admin'` |
| 7 | `/api/driver/*`, `/api/video/*`, `/api/quiz/*`, `/api/certificate/*` | มี session (⚠️ ยังไม่เช็ก role) |

```typescript
// src/lib/auth-edge.ts — ใช้ใน proxy.ts เท่านั้น (ห้ามมี Prisma)
export const { auth: authMiddleware } = NextAuth({
  providers: [],
  session: { strategy: 'jwt' },
  secret: process.env.AUTH_SECRET,
})
```

### 4.6 Guard helpers (`src/lib/admin-guard.ts`)

```typescript
requireSuperAdmin()      // → { ok: true, actorId, actorUsername } | { ok: false, response }
requireAdmin()           // แอดมินทุกระดับ
countActiveSuperAdmins(excludeId?)   // กันไม่ให้เหลือ SUPER_ADMIN ศูนย์คน
```

ใช้แบบนี้ในทุก route ที่ต้องการสิทธิ์:

```typescript
const guard = await requireSuperAdmin()
if (!guard.ok) return guard.response
const { actorId, actorUsername } = guard
```

---

## 5. ระบบจัดการผู้ใช้ (SUPER_ADMIN only)

### ความสามารถ

| ทำอะไรได้ | หมายเหตุ |
|---|---|
| เพิ่มผู้ใช้ | สุ่มรหัสผ่านแข็งแรงให้ แสดงครั้งเดียว บังคับเปลี่ยนตอนล็อกอินแรก |
| แก้ไขผู้ใช้ | ชื่อ / role |
| ระงับ–เปิดใช้ (SUSPEND / ACTIVATE) | ระงับแล้วล็อกอินไม่ได้ทันที |
| ลบผู้ใช้ | soft delete (`deleted_at`) |
| รีเซ็ตรหัสผ่าน | สุ่มใหม่ + ตั้ง `must_change_password: true` |
| ดูเวลาเข้าใช้ล่าสุด | `last_login_at` |
| ตั้งนโยบายอายุรหัสผ่าน | `AdminSecurityConfig.password_max_age_days` |
| ดูประวัติการกระทำ | `AdminAuditLog` |

### กฎนโยบายที่โค้ดบังคับไว้

- **ห้ามทำอะไรกับตัวเอง** ผ่านหน้าจัดการผู้ใช้ (ระงับ/ลบ/เปลี่ยน role ตัวเอง) — ใช้หน้าโปรไฟล์แทน
- **ห้ามเหลือ SUPER_ADMIN ที่ ACTIVE ศูนย์คน** — เช็กด้วย `countActiveSuperAdmins()` ก่อนทุกครั้ง
- **ใครรีเซ็ตรหัสผ่านได้**: SUPER_ADMIN รีเซ็ตให้คนอื่นได้ ส่วนเจ้าของบัญชีเปลี่ยนเองได้ที่หน้าโปรไฟล์ (ต้องกรอกรหัสเดิม)
- **รหัสที่สุ่มแสดงครั้งเดียว** ไม่เก็บ plaintext ไว้ที่ไหน ไม่เขียนลง audit log

### `src/lib/password.ts` (ใช้ได้ทั้ง server และ browser)

```typescript
GENERATED_PASSWORD_LENGTH = 16
PASSWORD_MIN_LENGTH = 12
PASSWORD_RULES: string[]                              // ข้อความเกณฑ์ แสดงใต้ฟอร์ม
generateStrongPassword(length?): string               // Web Crypto + rejection sampling
validatePassword(password, username?): string | null  // null = ผ่าน
```

- ใช้ `globalThis.crypto.getRandomValues` ไม่ใช่ `node:crypto` เพื่อให้ import จากหน้าเว็บได้ กฎจะได้มีชุดเดียว
- ตัดตัวอักษรที่สับสน (`0 O o 1 l I`) ออก เพราะรหัสต้องอ่านจากจอแล้วพิมพ์ต่อ
- การันตีมีครบ 4 ประเภท แล้วสลับตำแหน่งด้วย Fisher-Yates
- **ต้อง `validatePassword()` ทั้งฝั่งหน้าเว็บและฝั่ง API** หน้าเว็บถูกข้ามได้ด้วยการยิง API ตรง ๆ

### `src/lib/admin-audit.ts`

```typescript
writeAdminAudit({ actorId, actorUsername, action, targetId?, targetUsername?, detail?, ip? })
clientIp(request)   // x-forwarded-for → x-real-ip → 'unknown'
```

Action ที่มี: `CREATE_USER`, `UPDATE_USER`, `SUSPEND_USER`, `ACTIVATE_USER`, `DELETE_USER`, `RESET_PASSWORD`, `CHANGE_OWN_PASSWORD`, `UPDATE_POLICY`

> การเขียน log ล้มเหลวต้องไม่ทำให้การกระทำหลักพัง — ฟังก์ชันกลืน error ไว้แล้ว log ขึ้น console

---

## 6. ระบบหลักสูตร (Course) — ตัวหลักของระบบ

### 6.1 การจับคู่หลักสูตรกับคนขับ (`src/lib/training-status.ts`)

หลักสูตรหนึ่งตัวใช้กับคนขับคนไหน ตัดสินจาก **รุ่นรถ AND โครงการ**:

```typescript
courseMatchesDriver(course, driver)
  = matchesCarModel(course.target_car_model, driver.car_model)
  && matchesProjectType(course.target_project_type, driver.project_type)
```

- เป้าหมายเก็บเป็น **string คั่นด้วย comma** — `null` หรือว่าง = ไม่จำกัดช่องนั้น
- เทียบแบบ **ตัดช่องว่างหัวท้าย + ไม่สนตัวพิมพ์** เพราะค่าสองฝั่งมาจากการพิมพ์มือและจากระบบภายนอก/Excel ซึ่งมักมีช่องว่างติดมา
- `normalizeTargetList()` ใช้จัดรูปก่อนบันทึก — ทิ้งตัวว่างและตัวซ้ำ คืน `null` เมื่อไม่เหลืออะไร (ไม่ใช่ `''`)
- หน้า Admin ใช้ `TagInput` (`src/app/admin/(panel)/courses/TagInput.tsx`) ให้กรอกเป็น tag แล้วแปลงเป็น comma-separated

### 6.2 `TrainingStatus` — แหล่งความจริงเดียว

```typescript
type TrainingStatus =
  | 'PASSED'              // ผ่านครบทุกหลักสูตรบังคับ + มี certificate VALID
  | 'IN_PROGRESS'         // เริ่มแล้วแต่ยังไม่ครบ
  | 'NOT_STARTED'         // ยังไม่เริ่มเลย
  | 'REVOKED'             // เคยผ่านแต่ certificate ถูกเพิกถอน
  | 'NO_COURSE_ASSIGNED'  // ไม่มีหลักสูตรบังคับที่ตรงกับรุ่นรถ/โครงการ

getTrainingStatus(driverId)            // คนเดียว
getTrainingStatusMany(driverRefs)      // หลายคน — 4 query ไม่ว่าจะกี่คน
hasCompletedAllMandatory(result)       // = result.courses.pending.length === 0
```

ใช้ร่วมกันระหว่าง external API, การออก certificate ตอนเรียนจบ และการ mark ผ่านเองจากหน้า admin — **อย่าเขียนตรรกะซ้ำที่อื่น**

> ⚠️ `hasCompletedAllMandatory()` คืน `true` เมื่อไม่มีหลักสูตรบังคับที่ตรงเลย (เหมือน `.every()` บน array ว่าง) **ห้ามเพิ่มเงื่อนไข `required_total > 0`** เพราะจะเปลี่ยนเกณฑ์การออก certificate ของระบบเดิม สถานะ `NO_COURSE_ASSIGNED` คำนวณแยกใน `getTrainingStatusMany`

### 6.3 Admin Course Builder

- ลิสต์หลักสูตรจัดการผ่านเมนูจุดสามจุด (เปิด/ปิด, แก้ไข, ลบ)
- **หลักสูตรให้ความรู้**: ตั้ง `pass_score = 0` → UI แสดงว่า "ไม่ต้องสอบ"
- เพิ่ม Step ได้ 2 แบบ:
  - **VIDEO** — upload เข้า S3 (จำกัด 500MB) หรือแปะ URL + กำหนด % ที่ต้องดู
  - **QUIZ** — modal เลือกข้อสอบจาก Master Question Bank ด้วย checkbox (filter ตาม category ได้)
- **`is_required` toggle** — ติ๊กออกแล้วคนขับข้ามได้อิสระ ไม่ล็อก

### 6.4 Driver Step Player

- เริ่มเรียนครั้งแรกสร้าง `CourseAttempt`
- Progress bar ด้านบนคลิกกระโดดไป step ที่ปลดล็อกแล้วได้
- Step ที่ `is_required: false` มีปุ่ม "ข้ามขั้นตอนนี้ (Skip)"
- **Manual progression** — ดูจบ/สอบเสร็จแล้วระบบ**ไม่เปลี่ยนหน้าเอง** ปรับปุ่มให้กด "ไปขั้นตอนถัดไป" แทน
- หน้า Quiz เฉลยแบบ expandable พับเก็บไว้ด้านล่าง
- ผ่านครบทุก requirement → ตรวจว่ามี certificate ให้หรือไม่

---

## 7. ความปลอดภัยของการตัดสินผลการเรียน (สำคัญที่สุด)

ส่วนนี้คือช่องโหว่ที่เคยเปิดจริงและถูกพิสูจน์ว่าโจมตีได้ — **อย่าเขียนย้อนกลับ**

### 7.1 วิดีโอ — ห้ามเชื่อ `completed` จาก client

เดิมทั้ง `/api/video/progress` และ `/api/driver/courses/[id]/steps/[stepId]/progress` รับ `completed` ตรง ๆ ยิง `{"completed": true}` ครั้งเดียวก็ผ่านโดยไม่ต้องเปิดวิดีโอ แล้วไหลไปออกใบรับรองต่อ

ตอนนี้ทั้งสองเส้นทางคำนวณเองเหมือนกัน:

```typescript
const duration = Number(body.total_duration) || 0
const incomingWatched = Number(body.max_watched_time) || 0

// เวลาที่ดูต้องไม่ถอยหลังและไม่เกินความยาววิดีโอ
const watched = Math.min(
  Math.max(incomingWatched, existing?.max_watched_time ?? 0),
  duration > 0 ? duration : incomingWatched
)

const requiredPercent = step.video_required_percentage ?? 95   // หรือ video.required_watch_percentage
const watchedPercent = duration > 0 ? (watched / duration) * 100 : 0
const isCompleted = (existing?.completed ?? false) || watchedPercent >= requiredPercent
```

- ดูจบแล้วจะไม่ถอยกลับเป็นไม่จบ (sticky)
- response คืน `required_percent` และ `watched_percent` ให้หน้าเว็บแสดงผล
- อัปเดตสถานะคนขับใช้ `updateMany` + filter `onboarding_status: 'NOT_STARTED'` ไม่ใช่ `update` ตรง ๆ

### 7.2 ข้อสอบ — ชุดข้อสอบและตัวหารมาจาก server เท่านั้น

เดิมใช้ `Object.keys(answers)` ที่ client ส่งมาเป็นทั้งตัวตั้งและตัวหาร ส่งคำตอบมาข้อเดียวที่ถูกจึงได้ 100% ทันที

**`PUT /api/driver/courses/[id]/steps/[stepId]/progress`** (ชุดข้อสอบของ step):

```typescript
const assignedIds = step.question_ids as string[]          // จาก DB เท่านั้น
const questions = await prisma.question.findMany({
  where: { id: { in: assignedIds }, is_active: true },     // นับเฉพาะข้อที่ยัง active
})
const answeredAssigned = questions.filter(q => answers[q.id] !== undefined)
if (answeredAssigned.length < questions.length) return error('ต้องตอบให้ครบทุกข้อ ...')
const score = (correct / questions.length) * 100
```

**`POST /api/quiz/submit`** (flow เก่า ที่ไม่ได้เก็บว่าสุ่มข้อไหนให้ใคร):

```typescript
const activeCount = await prisma.question.count({ where: { is_active: true } })
const requiredCount = Math.min(quizConfig?.num_questions || 10, activeCount)
// Math.min สำคัญ — ถ้าไม่ใส่ คนที่ตอบครบทุกข้อที่เห็นจะสอบตกยกแผง
// เมื่อแอดมินปิดใช้งานข้อสอบบางข้อ
if (questions.length < requiredCount) return error('ต้องตอบให้ครบทุกข้อ ...')
const score = (correct / requiredCount) * 100
```

### 7.3 Step ต้องเป็นของหลักสูตรที่ส่งมาจริง

```typescript
if (step.course_id !== courseId) {
  return NextResponse.json({ error: 'Step does not belong to this course' }, { status: 400 })
}
```

กันการเอา `stepId` ของหลักสูตรอื่นมาสวมเพื่อให้หลักสูตรปัจจุบันผ่าน — ต้องเช็กทั้ง POST และ PUT

### 7.4 Anti-cheat ฝั่งหน้าเว็บ (เป็นแค่ UX ไม่ใช่ security)

```typescript
// ห้าม seek ข้ามไปข้างหน้าเกิน 2 วินาทีจาก max ที่เคยดู
if (ct > maxWatchedRef.current + 2) videoRef.current.currentTime = maxWatchedRef.current
if (ct > maxWatchedRef.current) maxWatchedRef.current = ct
```

สลับ tab → pause อัตโนมัติ + warning · save progress ทุก 5 วินาทีและตอน pause

---

## 8. External API (สำหรับระบบสัญญา)

**เราเป็นคนสร้าง API เอง** ระบบสัญญาเป็นฝ่ายเรียกเข้ามา ไม่ได้ยิง webhook มาให้

### 8.1 Authentication

```
Authorization: Bearer <EXTERNAL_API_KEY>
```

- เป็น **static shared key** ตัวเดียว เก็บใน env `EXTERNAL_API_KEY` เทียบแบบตรงตัว
- `/api/external/*` อยู่ใน public list ของ `proxy.ts` — route ตรวจ key เอง
- ทุกคำขอบันทึกลง `ExternalApiLog` (key เก็บแบบ mask)

### 8.2 `POST /api/external/drivers` — สร้างคนขับเป็นชุด

```jsonc
{
  "drivers": [
    {
      "full_name": "สมชาย ใจดี",       // required
      "national_id": "1100100100001",  // required, 13 หลัก (ตัดอักขระที่ไม่ใช่ตัวเลขออกก่อน)
      "date_of_birth": "1985-03-15",   // required, YYYY-MM-DD
      "case_id": "CASE-001",           // optional
      "phone": "0812345678",           // optional
      "car_model": "EV7",              // optional — ใช้จับคู่หลักสูตร
      "project_type": "แท็กซี่ไฟฟ้า"     // optional — ใช้จับคู่หลักสูตร
    }
  ]
}
```

- เลขบัตรซ้ำ = **ปฏิเสธรายการนั้น** ไม่อัปเดตทับ (`เลขบัตร X มีในระบบแล้ว`)
- ประมวลผลทีละรายการ รายการที่ผิดไม่ทำให้ทั้งชุดล้ม
- response: `{ created, failed, errors: [{ index, national_id, error }] }`
- ระบบสัญญาจะส่ง `project_type` อะไรมา เราก็บันทึกตามนั้น (เราไม่ได้กำหนดชุดค่า)

### 8.3 `POST /api/external/drivers/status` — ถามสถานะการอบรม

```jsonc
{ "national_ids": ["1100100100001", "..."] }   // สูงสุด 100 รายการ
```

ข้อจำกัด: `MAX_BATCH = 100`, `MAX_BODY_BYTES = 256KB`, log ตัดที่ `MAX_LOGGED_BODY_CHARS = 4000`

แต่ละรายการคืน:

```typescript
{
  national_id, case_id, full_name, car_model,
  driver_status: 'ACTIVE' | 'INACTIVE' | null,
  passed: boolean,
  training_status: TrainingStatus | 'NOT_FOUND',
  passed_at: string | null
}
```

---

## 9. API Route Structure (ปัจจุบัน)

### Admin (`role: admin` — ผ่าน proxy ชั้น 6)
```
GET/PUT             /api/admin/video
POST                /api/admin/video/upload
GET/POST/PUT/DELETE /api/admin/questions
GET/POST            /api/admin/courses
GET/PUT/DELETE      /api/admin/courses/[id]
POST/PUT            /api/admin/courses/[id]/steps        — POST = เพิ่ม, PUT = จัดลำดับ
PUT/DELETE          /api/admin/courses/[id]/steps/[stepId]
GET/PUT             /api/admin/courses/[id]/attendees
GET/POST            /api/admin/drivers
GET/PUT/DELETE      /api/admin/drivers/[id]
GET                 /api/admin/drivers/[id]/full
GET                 /api/admin/drivers/car-models      — distinct รุ่นรถ (autocomplete)
GET                 /api/admin/drivers/project-types   — distinct โครงการ (autocomplete)
POST                /api/admin/drivers/import          — Excel
GET/PUT             /api/admin/certificates
GET                 /api/admin/me                      — ข้อมูลตัวเอง + วันหมดอายุรหัส
POST                /api/admin/change-password         — เปลี่ยนรหัสตัวเอง
```

### Admin — SUPER_ADMIN only (proxy ชั้น 3 + `requireSuperAdmin()` ซ้ำใน route)
```
GET/POST            /api/admin/users
PUT/DELETE          /api/admin/users/[id]
POST                /api/admin/users/[id]/reset-password
GET                 /api/admin/users/audit-log
GET/PUT             /api/admin/users/policy
```

### Driver (มี session — ⚠️ ยังไม่เช็ก role)
```
GET      /api/driver/courses
GET      /api/driver/courses/[id]
POST/PUT /api/driver/courses/[id]/steps/[stepId]/progress   — POST = วิดีโอ, PUT = ส่งข้อสอบ
GET      /api/driver/courses/[id]/steps/[stepId]/review
GET      /api/driver/progress
GET      /api/driver/questions
GET      /api/video/current
GET/POST /api/video/progress        — flow เก่า /dashboard/training
GET      /api/quiz/status
GET      /api/quiz/questions
POST     /api/quiz/submit           — flow เก่า /dashboard/quiz
GET      /api/certificate/mine
GET      /api/certificate/generate
```

### Public
```
POST  /api/external/drivers
POST  /api/external/drivers/status
GET   /api/health
*     /api/auth/[...nextauth]
```

---

## 10. หน้าจอ

### Admin — `src/app/admin/(panel)/`

สร้างเป็น route group `(panel)` เพราะ `/admin/login` และ `/admin/change-password` อยู่นอก layout ที่มี sidebar

```
/admin                       — Dashboard
/admin/courses               — จัดการหลักสูตร
/admin/courses/[id]          — Course Builder
/admin/courses/[id]/attendees— ผู้เข้าอบรม
/admin/drivers               — จัดการคนขับ
/admin/drivers/[id]          — รายละเอียดคนขับ
/admin/drivers/import        — นำเข้าจาก Excel
/admin/videos                — จัดการวิดีโอ (flow เก่า)
/admin/quiz                  — Question Bank + config
/admin/certificates          — จัดการใบรับรอง
/admin/users                 — จัดการผู้ใช้ (SUPER_ADMIN)
/admin/profile               — โปรไฟล์ + เปลี่ยนรหัสผ่าน
/admin/login                 — นอก panel
/admin/change-password       — นอก panel (หน้าบังคับเปลี่ยนรหัส)
```

**Sidebar แบ่งเป็นหมวด** (`navGroups` ใน layout):

| หมวด | เมนู | เงื่อนไข |
|---|---|---|
| จัดการระบบอบรม | แดชบอร์ด, จัดการหลักสูตร, จัดการคนขับ, จัดการข้อสอบ, จัดการ Certificate | ทุกคน |
| ผู้ดูแลระบบ | จัดการผู้ใช้ | `superAdminOnly: true` |
| บัญชี | โปรไฟล์ | ทุกคน (อยู่ท้ายสุด) |

### Driver — `src/app/dashboard/`
```
/dashboard                                  — Overview + รายการหลักสูตร
/dashboard/courses/[id]                     — รายละเอียดหลักสูตร
/dashboard/courses/[id]/steps/[stepId]      — Step Player
/dashboard/certificate                      — ดู/ดาวน์โหลด PDF
/dashboard/training                         — flow เก่า (วิดีโอ global)
/dashboard/quiz                             — flow เก่า
```

> `/dashboard/quiz` ยังลิงก์ไปยัง flow เก่าอยู่ (`src/app/dashboard/quiz/page.tsx:151`) ทั้งสอง flow จึงต้องปลอดภัยเท่ากัน

---

## 11. UI Design System

### Color palette (TailwindCSS v4 `@theme`)
```css
--color-ev7-50  → #ecfdf5
--color-ev7-500 → #10b981   /* primary */
--color-ev7-600 → #059669
--color-ev7-700 → #047857
```

### CSS Classes (`globals.css`)

| Class | Purpose |
|---|---|
| `.btn-primary` / `.btn-secondary` / `.btn-danger` | ปุ่มหลัก / รอง / อันตราย |
| `.input-field` | input ขอบเขียวตอน focus |
| `.stat-card` / `.glass-card` | การ์ด |
| `.badge` (+ `-success -warning -danger -info -gray`) | pill badge |
| `.modal-overlay` / `.modal-content` | modal |
| `.gradient-bg` / `.gradient-bg-dark` | พื้นไล่สีเขียว |
| `.animate-fade-in` / `.animate-pulse-glow` | animation |
| `.table-container` | ครอบตารางให้เลื่อนแนวนอนได้ |
| `.progress-ring` | SVG circle progress |

### Typography
`Inter` + `Noto Sans Thai` ผ่าน Google Fonts

> **Gotcha — placeholder ไทยในช่อง monospace**: ช่องที่ตั้งใจให้ค่าที่กรอกเป็น monospace (Case ID, เลขบัตร, รหัสผ่าน) มีปัญหาว่าฟอนต์ monospace ไม่มีตัวอักษรไทย เบราว์เซอร์จึงหยิบฟอนต์ไทยของเครื่องมาแทนทีละตัว placeholder เลยตัวห่างและไม่เข้ากับที่อื่น แก้ด้วยกฎนี้ใน `globals.css` (อย่าลบ):
>
> ```css
> .font-mono::placeholder {
>   font-family: var(--font-sans);
>   letter-spacing: normal;
> }
> ```

---

## 12. UI Patterns ที่ต้องทำตาม

### 12.1 Sidebar ที่ตรึงอยู่กับที่ (ทั้งฝั่ง admin และ driver)

```html
<aside class="hidden lg:flex lg:flex-col lg:w-64
              lg:h-screen lg:sticky lg:top-0 lg:self-start lg:overflow-y-auto ...">
<main class="flex-1 min-w-0 min-h-screen">
```

- **`h-screen` ไม่ใช่ `min-h-screen`** — `min-h-screen` ทำให้ flex ยืด aside สูงเท่าเนื้อหาทั้งหน้า `sticky` จึงไม่มีผล ชื่อผู้ใช้กับปุ่มออกจากระบบที่อยู่ก้นแถบเลยหลุดจอไป
- `self-start` กัน flex ยืดกลับมาเต็มความสูง
- `overflow-y-auto` เผื่อจอเตี้ยจนเมนูล้น
- `min-w-0` ที่ `<main>` กันเนื้อหากว้าง (ตาราง) ดันแถบเมนูจนเพี้ยน

### 12.2 ตารางที่ไม่ warp

ครอบด้วย `.table-container` + คลาส `.table-nowrap` → `width: max-content` + `min-width: 100%` + `white-space: nowrap` ทุกคอลัมน์กว้างพอดีเนื้อหา ถ้ารวมแล้วเกินจอให้เลื่อนแนวนอนใน container แทนการตัดคำลงบรรทัดใหม่

ความสูงแถวมาตรฐาน **~52px** มาจาก `padding: 0.75rem 1rem` บน `th`/`td` (ลดจาก 55px ตามที่เจ้าของระบบเลือก เพื่อให้หน้า Certificate สูงเท่าหน้าจัดการคนขับ)

### 12.3 Pagination

Server-side ทั้งหน้าคนขับและหน้า Certificate ส่ง `page` + `limit` แล้วคืน `total` มาคำนวณจำนวนหน้า

### 12.4 `BuddhistDateInput` (`src/components/ui/BuddhistDateInput.tsx`)

```typescript
<BuddhistDateInput value={isoDate} onChange={(iso) => ...} required id="dob" />
```

- รับ/ส่งเป็น **ISO ค.ศ. `YYYY-MM-DD`** เหมือน `<input type="date">` เดิม แต่แสดงเป็น **พ.ศ. `วว/ดด/ปปปป`**
- **ต้องมีปฏิทินให้กดเลือก** — เจ้าของระบบยืนยันข้อนี้ชัดเจน (ห้ามทำเป็น text input เปล่า ๆ) มี month select + year select ย้อน 100 ปี + day grid ปิดด้วย Esc/คลิกนอก
- ปีมากกว่า 2400 ตีความเป็น พ.ศ. นอกนั้นเป็น ค.ศ. — **ใช้เกณฑ์เดียวกับตัวอ่าน Excel ในหน้านำเข้าคนขับ**
- `BE_OFFSET = 543`

### 12.5 `PasswordInput` (`src/components/ui/PasswordInput.tsx`)

ช่องรหัสผ่านทุกที่ในระบบต้องใช้ตัวนี้ (มีปุ่มตาเปิด–ปิด) — รวมหน้าล็อกอินแอดมิน หน้าล็อกอินคนขับ (ช่องวันเกิด) หน้าเปลี่ยนรหัส และหน้าจัดการผู้ใช้

### 12.6 กล่องเกณฑ์รหัสผ่าน

"รหัสผ่านที่ดีควรเป็นแบบนี้" แสดง **ใต้ช่องกรอกทั้งหมด ก่อนปุ่มส่ง** เสมอ เนื้อหามาจาก `PASSWORD_RULES`

### 12.7 Placeholder

ทุก input ในทุก modal ต้องมี placeholder ที่เป็นตัวอย่างจริง ไม่ใช่ซ้ำกับ label

---

## 13. Utility Functions (`src/lib/utils.ts`)

```typescript
cn(...inputs)              // clsx + twMerge
maskNationalId(id)         // "1-xxxx-xxxxx-XX-x"
maskPhone(phone)
maskDateOfBirth(date)
formatDate(date)           // "15 เมษายน 2568" (พ.ศ.)
formatDateTime(date)
generateCertificateNo()    // "EV7-{ค.ศ.}-{6 หลัก}"
formatPercentage(value)    // "85%"
```

---

## 14. Prisma & DB Patterns

### 14.1 Client singleton — ต้องมี adapter (Prisma 7)

```typescript
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'

function createPrismaClient() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  return new PrismaClient({ adapter: new PrismaPg(pool) })
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient()
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
```

> Prisma 7 **บังคับ** ให้ระบุ adapter — `new PrismaClient()` เปล่า ๆ จะพังตอน runtime
> `datasource db` ใน schema ไม่มี `url` เพราะ connection string ไปอยู่ที่ Pool แล้ว
> สคริปต์ใน `prisma/` ต้องสร้าง client เองด้วย adapter เหมือนกัน และรันด้วย `npx tsx --env-file=.env`

### 14.2 `postinstall` — กัน client ค้างเวอร์ชันเก่า

```json
"postinstall": "prisma generate"
```

เคยเจอปัญหา Prisma client ค้างรุ่นเก่าหลัง `npm install` ทำให้ field ที่เพิ่งเพิ่มใน schema หาไม่เจอ

### 14.3 Commands

```bash
npm run db:push      # push schema (ไม่สร้าง migration file)
npm run db:generate  # regenerate client
npm run db:seed      # ⚠️ ห้ามรันบนข้อมูลจริง
npm run db:studio
```

### 14.4 `force-dynamic`

```typescript
export const dynamic = 'force-dynamic'   // Server Component / API route ที่อ่าน real-time
```

### 14.5 Index ที่มีอยู่

`course_steps(course_id)`, `course_step_progress(step_id)`, `course_attempts(driver_id, course_id)`, `admin_audit_logs(created_at)`, `admin_audit_logs(target_id)`, `external_api_logs(endpoint, created_at)`

---

## 15. S3 / File Storage

```env
S3_ENDPOINT=https://sgp1.digitaloceanspaces.com
S3_REGION=sgp1
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_BUCKET=ev7training
```

```typescript
uploadToS3(key, buffer, contentType)                       // < 50MB
uploadLargeToS3(key, buffer | ReadableStream, contentType) // multipart 10MB/part, 4 concurrent
```

Key pattern: `ev7training/video/{timestamp}_{safeName}.{ext}`
URL pattern: `https://{BUCKET}.{ENDPOINT_WITHOUT_PROTOCOL}/{key}`

Route อัปโหลดต้องมี `export const runtime = 'nodejs'` ไม่งั้น Buffer ไม่ทำงาน

```typescript
// next.config.ts
serverExternalPackages: ["@aws-sdk/client-s3", "@aws-sdk/lib-storage"],
experimental: {
  proxyClientMaxBodySize: "500mb",
  serverActions: { bodySizeLimit: "500mb" },   // ⚠️ กว้างเกินไป ดูข้อ 20
}
```

---

## 16. Seed

```bash
SEED_ADMIN_PASSWORD='...' npm run db:seed   # กำหนดเอง
npm run db:seed                             # สุ่มให้ แสดงครั้งเดียว
```

- **ไม่ hardcode `admin123` อีกแล้ว** — เดิมใครอ่าน repo ได้ก็ล็อกอินเป็นแอดมินได้
- มีบัญชี `admin` อยู่แล้ว → **ไม่แตะรหัสเดิม** แค่แจ้งว่าให้ SUPER_ADMIN คนอื่นรีเซ็ตให้
- สร้างใหม่โดยไม่ได้กำหนดรหัส → `must_change_password: true` บังคับเปลี่ยนตอนล็อกอินแรก

### สคริปต์ mock (ไม่ใช่ seed หลัก)
`prisma/seed-mock-certificates.ts`, `seed-mock-attendees.ts`, `seed-mock-audit-log.ts` — ใช้ดูหน้าตา UI เวลาข้อมูลเยอะ (pagination, ความสูงหน้า)

---

## 17. Environment Variables

```env
DATABASE_URL=postgresql://...
AUTH_SECRET=...              # NextAuth JWT secret
AUTH_TRUST_HOST=true         # จำเป็นตอนรัน next start นอก Vercel
AUTH_URL=http://localhost:3005
EXTERNAL_API_KEY=...         # shared key ของระบบสัญญา
SEED_ADMIN_PASSWORD=...      # optional — ใช้ตอน seed เท่านั้น
S3_ENDPOINT=...
S3_REGION=sgp1
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_BUCKET=ev7training
```

> 🚫 `PASS_FOR_ALL` **ถูกยกเลิกแล้ว** ถ้ายังมีใน `.env` ของเครื่องไหน ให้ลบทิ้ง

---

## 18. Deployment & การทดสอบ

```bash
prisma generate && next build     # build
npm run dev                       # dev (--turbopack)
```

- `output: "standalone"`, Multi-stage Docker, Node.js 20

### การทดสอบที่เชื่อถือได้

**dev server เสิร์ฟ CSS/route เก่าค้างบ่อยมาก** — เวลาจะยืนยันว่าแก้ได้จริง ให้ build แล้วรัน production:

```bash
npm run build && AUTH_TRUST_HOST=true AUTH_URL=http://localhost:3005 npx next start -p 3005
```

ล็อกอินผ่าน curl สำหรับทดสอบ API:

```bash
CSRF=$(curl -s -c jar.txt "$B/api/auth/csrf" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
curl -s -c jar.txt -b jar.txt -X POST "$B/api/auth/callback/driver-login" \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  --data-urlencode "csrfToken=$CSRF" --data-urlencode "json=true" \
  --data-urlencode "national_id=..." --data-urlencode "date_of_birth=YYYY-MM-DD"
```

> **สร้างข้อมูลทดสอบเป็นคนขับใหม่เสมอ แล้วลบทิ้งให้หมดหลังทดสอบ** อย่าทดสอบทับข้อมูลที่มีอยู่

---

## 19. Error Handling

**ห้ามส่ง `err.message` กลับไปให้ client** error ของ Prisma บอกชื่อ ORM โครงสร้าง query และชื่อโมเดลทั้งหมด

```typescript
} catch (err) {
  console.error('[admin/drivers/:id] แก้ไขคนขับไม่สำเร็จ:', err)
  return NextResponse.json({ error: 'แก้ไขข้อมูลคนขับไม่สำเร็จ' }, { status: 500 })
}
```

จุดที่แก้แล้ว: `admin/drivers/[id]` (PUT + DELETE), `admin/drivers/car-models`, `admin/drivers/import` (รายแถว), `admin/courses/[id]/attendees`, `external/drivers` (รายรายการ)

> **ข้อความ validation ที่ตั้งใจให้ผู้ใช้เห็นยังต้องอยู่เหมือนเดิม** เช่น `เลขบัตรประชาชนนี้มีในระบบแล้ว`, `national_id must be 13 digits`, `ต้องตอบให้ครบทุกข้อ ...` — เปลี่ยนเฉพาะ catch-all ของ error ที่ไม่คาดคิด

---

## 20. ช่องโหว่/หนี้ทางเทคนิคที่ยังเปิดอยู่

รายการนี้ตรวจพบและรายงานแล้ว แต่ยังไม่ได้แก้ **อย่าบอกว่าระบบปลอดภัยแล้ว**

| # | เรื่อง | สถานะ |
|---|---|---|
| 1 | **ปลอมความยาววิดีโอ** — ส่ง `{"max_watched_time":10,"total_duration":10}` ก็ผ่านด่านวิดีโอได้ เพราะ `CourseStep` ไม่มีฟิลด์เก็บความยาวจริง ไม่มีอะไรให้ server เทียบ | **เจ้าของขอพักไว้ก่อน** · ถ้าจะแก้ ต้องเพิ่ม `video_duration_seconds` ใน `CourseStep` (อ่านตอนอัปโหลด) แล้วใช้ค่านั้นเป็นตัวหาร |
| 2 | **API key ของระบบสัญญาเป็น static key ตัวเดียว** ไม่หมุน ไม่มี scope ไม่มี rate limit | **เจ้าของขอพักไว้ก่อน** (ออกแบบทางแก้ไว้แล้ว) |
| 3 | ไม่มี rate limiting ที่ไหนเลย รวมถึงหน้าล็อกอิน | ยังไม่แก้ |
| 4 | ไม่มี security headers (CSP, HSTS, X-Frame-Options) | ยังไม่แก้ |
| 5 | `bodySizeLimit: "500mb"` ใช้กับทุก server action ไม่ใช่แค่หน้าอัปโหลดวิดีโอ | ยังไม่แก้ |
| 6 | `/api/driver/*`, `/api/video/*`, `/api/quiz/*`, `/api/certificate/*` เช็กแค่ว่ามี session **ไม่เช็ก role** แอดมินยิงได้ | ยังไม่แก้ |
| 7 | API route ฝั่ง admin อีกหลายตัวพึ่ง `proxy.ts` อย่างเดียว ยังไม่เรียก `requireAdmin()` เอง | ยังไม่แก้ |
| 8 | `external_api_logs` เก็บ PII เต็มรูปแบบ ไม่มี retention policy | ยังไม่แก้ |
| 9 | `generateCertificateNo()` ใช้ `Math.random()` 6 หลัก — มีโอกาสชนกัน (birthday problem) และไม่มี retry ตอนชน | ยังไม่แก้ |
| 10 | ไม่ validate ว่า `correct_answer` อยู่ในช่วงของ `options` | ยังไม่แก้ |
| 11 | บัญชี `admin` ที่ใช้อยู่ยังมีรหัส `admin123` (ของเดิมก่อนแก้ seed) — **ต้องเปลี่ยนก่อนขึ้น prod** | ยังไม่แก้ |
| 12 | คอลัมน์ timestamp เป็น `timestamp without time zone` คลาดจากค่าที่แอปเขียน ~7 ชั่วโมง | แก้เฉพาะจุดที่กระทบ |

---

## 21. Known Patterns & Gotchas

### Question `options`
```typescript
const opts = typeof q.options === 'string' ? JSON.parse(q.options) : q.options
```

### `params` เป็น Promise (Next.js 16)
```typescript
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
}
```

### Admin Layout ไม่ render บนหน้า login
กันไว้สองชั้น — `/admin/login` กับ `/admin/change-password` อยู่นอก route group `(panel)` อยู่แล้ว และ layout ยังเช็ก `if (pathname === '/admin/login') return <>{children}</>` ซ้ำอีกที

### Auth Edge vs Full Auth
- `auth-edge.ts` → `proxy.ts` เท่านั้น (ห้ามมี Prisma)
- `auth.ts` → API routes + Server Components (มี Prisma)

### React: อย่า setState ใน useEffect เพื่อ sync props
ESLint rule `react-hooks/set-state-in-effect` จะ error — ใช้ render-time state adjustment pattern ของ React แทน

### หลังเปลี่ยนรหัสผ่านแล้ว redirect
`router.replace('/admin')` จะโดน proxy เด้งกลับเพราะ JWT ยังค้างธงเก่า → ใช้ `window.location.href = '/admin'` เพื่อให้โหลดใหม่ทั้งหน้า

### `GET /api/driver/progress` คืน
```typescript
{ videoProgress, videoCompleted, quizPassed, quizAttempts, maxAttempts, quizScore, certificateNo, onboardingStatus }
```

---

*อัปเดตล่าสุด: 2026-12-04*
