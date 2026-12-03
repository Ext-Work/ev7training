import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'

export type AdminAuditAction =
  | 'CREATE_USER'
  | 'UPDATE_USER'
  | 'SUSPEND_USER'
  | 'ACTIVATE_USER'
  | 'DELETE_USER'
  | 'RESET_PASSWORD'
  | 'CHANGE_OWN_PASSWORD'
  | 'UPDATE_POLICY'

interface AuditParams {
  actorId: string
  actorUsername: string
  action: AdminAuditAction
  targetId?: string | null
  targetUsername?: string | null
  /** ห้ามใส่รหัสผ่านลงตรงนี้เด็ดขาด */
  detail?: Record<string, unknown> | null
  ip?: string | null
}

export function clientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown'
}

/**
 * บันทึกประวัติการกระทำกับบัญชีแอดมิน
 *
 * ห้ามให้การเขียน log ล้มเหลวไปทำให้การกระทำหลักพัง จึงกลืน error ไว้ที่นี่
 * แล้วแค่ log ขึ้น console ให้รู้ว่ามีปัญหา
 */
export async function writeAdminAudit(params: AuditParams): Promise<void> {
  try {
    await prisma.adminAuditLog.create({
      data: {
        actor_id: params.actorId,
        actor_username: params.actorUsername,
        action: params.action,
        target_id: params.targetId ?? null,
        target_username: params.targetUsername ?? null,
        detail: (params.detail ?? undefined) as never,
        ip_address: params.ip ?? null,
      },
    })
  } catch (err) {
    console.error('[AdminAudit] บันทึกประวัติไม่สำเร็จ:', err)
  }
}
