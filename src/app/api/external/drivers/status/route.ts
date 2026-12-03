import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTrainingStatusMany, TrainingStatus } from '@/lib/training-status'

export const dynamic = 'force-dynamic'

const ENDPOINT = '/api/external/drivers/status'
const MAX_BATCH = 100
const MAX_BODY_BYTES = 256 * 1024
const MAX_LOGGED_BODY_CHARS = 4000

interface StatusResultItem {
  national_id: string
  case_id: string | null
  full_name: string | null
  car_model: string | null
  driver_status: 'ACTIVE' | 'INACTIVE' | null
  passed: boolean
  training_status: TrainingStatus | 'NOT_FOUND'
  passed_at: string | null
}

/**
 * POST /api/external/drivers/status
 * ตรวจสถานะการอบรมของคนขับเป็นชุด สำหรับให้ระบบสัญญาเรียกใช้
 *
 * Body: { "national_ids": ["1234567890123", ...] }  (สูงสุด 100 รายการ)
 */
export async function POST(request: NextRequest) {
  const ip =
    request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown'

  // --- Authenticate via API Key ---
  const expectedKey = process.env.EXTERNAL_API_KEY
  if (!expectedKey) {
    console.error('[ExternalAPI] EXTERNAL_API_KEY is not configured')
    return NextResponse.json({ error: 'API is not configured' }, { status: 500 })
  }

  const authHeader = request.headers.get('authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    await logRequest({
      requestBody: {},
      responseBody: { error: 'Missing Authorization header' },
      statusCode: 401,
      ip,
      apiKey: null,
    })
    return NextResponse.json(
      { error: 'Missing Authorization header. Use: Authorization: Bearer <API_KEY>' },
      { status: 401 }
    )
  }

  const apiKey = authHeader.slice(7) // Remove "Bearer "
  if (apiKey !== expectedKey) {
    await logRequest({
      requestBody: {},
      responseBody: { error: 'Invalid API Key' },
      statusCode: 401,
      ip,
      apiKey: maskKey(apiKey),
    })
    return NextResponse.json({ error: 'Invalid API Key' }, { status: 401 })
  }

  // --- Parse body ---
  // next.config.ts ตั้ง body limit ไว้ 500mb เพื่อรองรับการอัปโหลดวิดีโอ
  // endpoint นี้รับแค่ลิสต์เลขบัตร จึงกันไว้ที่ 256KB (100 รายการใช้ประมาณ 2KB)
  // วัดจากขนาดจริงที่อ่านได้ ไม่เชื่อ header content-length ซึ่งฝั่ง client ปลอมได้
  let body: unknown
  try {
    const raw = await request.text()
    if (raw.length > MAX_BODY_BYTES) {
      return badRequest(`Request body too large. Maximum ${MAX_BODY_BYTES} bytes`, {}, ip, apiKey)
    }
    body = JSON.parse(raw)
  } catch {
    return badRequest('Invalid JSON body', {}, ip, apiKey)
  }

  const nationalIdsRaw = (body as { national_ids?: unknown })?.national_ids

  if (!Array.isArray(nationalIdsRaw) || nationalIdsRaw.length === 0) {
    return badRequest(
      'Request body must contain a non-empty "national_ids" array',
      body,
      ip,
      apiKey
    )
  }

  if (nationalIdsRaw.length > MAX_BATCH) {
    return badRequest(
      `Too many items. Maximum ${MAX_BATCH} national_ids per request`,
      body,
      ip,
      apiKey
    )
  }

  // Normalize (ตัดขีด/ช่องว่างออก) และตัดตัวซ้ำ — คงลำดับที่ส่งมา
  const nationalIds = [
    ...new Set(
      nationalIdsRaw.map(id => String(id).replace(/\D/g, '')).filter(id => id.length > 0)
    ),
  ]

  if (nationalIds.length === 0) {
    return badRequest('No valid national_id found in request', body, ip, apiKey)
  }

  // --- Look up drivers + their training status ---
  const drivers = await prisma.driver.findMany({
    where: { national_id: { in: nationalIds } },
    select: {
      id: true,
      national_id: true,
      case_id: true,
      full_name: true,
      car_model: true,
      project_type: true,
      status: true,
    },
  })

  const statusMap = await getTrainingStatusMany(
    drivers.map(d => ({ id: d.id, car_model: d.car_model, project_type: d.project_type }))
  )
  const driverByNationalId = new Map(drivers.map(d => [d.national_id, d]))

  const results: StatusResultItem[] = nationalIds.map(nationalId => {
    const driver = driverByNationalId.get(nationalId)

    if (!driver) {
      return {
        national_id: nationalId,
        case_id: null,
        full_name: null,
        car_model: null,
        driver_status: null,
        passed: false,
        training_status: 'NOT_FOUND',
        passed_at: null,
      }
    }

    const status = statusMap.get(driver.id)

    return {
      national_id: driver.national_id,
      case_id: driver.case_id,
      full_name: driver.full_name,
      car_model: driver.car_model,
      driver_status: driver.status,
      passed: status?.passed ?? false,
      training_status: status?.status ?? 'NOT_STARTED',
      passed_at: status?.passed_at ? status.passed_at.toISOString() : null,
    }
  })

  const responseBody = {
    results,
    checked_at: new Date().toISOString(),
  }

  // Log แบบย่อ — เก็บเฉพาะเลขบัตรที่ถาม + ยอดสรุป ไม่เก็บ results เต็ม
  await logRequest({
    requestBody: { national_ids: nationalIds },
    responseBody: {
      summary: {
        total: results.length,
        passed: results.filter(r => r.passed).length,
        not_passed: results.filter(r => !r.passed && r.training_status !== 'NOT_FOUND').length,
        not_found: results.filter(r => r.training_status === 'NOT_FOUND').length,
      },
      checked_at: responseBody.checked_at,
    },
    statusCode: 200,
    ip,
    apiKey: maskKey(apiKey),
  })

  return NextResponse.json(responseBody, {
    headers: { 'Cache-Control': 'no-store' },
  })
}

// --- Helper: 400 response + log ---
async function badRequest(message: string, body: unknown, ip: string, apiKey: string) {
  await logRequest({
    requestBody: (body ?? {}) as Record<string, unknown>,
    responseBody: { error: message },
    statusCode: 400,
    ip,
    apiKey: maskKey(apiKey),
  })
  return NextResponse.json({ error: message }, { status: 400 })
}

// --- Helper: Log API request ---
interface LogParams {
  requestBody: unknown
  responseBody: unknown
  statusCode: number
  ip: string
  apiKey: string | null
}

/** กัน log บวม — body ที่ยาวเกินกำหนดจะถูกเก็บเป็นตัวอย่างสั้น ๆ แทน */
function truncateForLog(body: unknown): unknown {
  const json = JSON.stringify(body ?? {})
  if (json.length <= MAX_LOGGED_BODY_CHARS) return body
  return { truncated: true, original_size: json.length, preview: json.slice(0, MAX_LOGGED_BODY_CHARS) }
}

async function logRequest(params: LogParams) {
  try {
    await prisma.externalApiLog.create({
      data: {
        endpoint: ENDPOINT,
        method: 'POST',
        request_body: truncateForLog(params.requestBody) as never,
        response_body: params.responseBody as never,
        status_code: params.statusCode,
        ip_address: params.ip,
        api_key_used: params.apiKey,
      },
    })
  } catch (err) {
    console.error('[ExternalAPI] Failed to write log:', err)
  }
}

// --- Helper: Mask API key for logging (show first 8 chars) ---
function maskKey(key: string): string {
  if (key.length <= 8) return '***'
  return key.slice(0, 8) + '***'
}
