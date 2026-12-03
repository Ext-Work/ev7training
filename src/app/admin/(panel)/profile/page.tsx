'use client'

import { useState, useEffect, useCallback } from 'react'
import { useModal } from '@/components/ui/ModalProvider'
import { User, ShieldCheck, Clock, KeyRound, CalendarPlus } from 'lucide-react'
import { formatDateTime } from '@/lib/utils'
import ChangePasswordForm from '@/components/admin/ChangePasswordForm'

interface MeResponse {
  admin: {
    id: string
    username: string
    name: string
    role: 'SUPER_ADMIN' | 'ADMIN'
    status: 'ACTIVE' | 'SUSPENDED'
    last_login_at: string | null
    password_changed_at: string
    must_change_password: boolean
    created_at: string
  }
  password_policy: { max_age_days: number; days_left: number | null }
}

export default function ProfilePage() {
  const modal = useModal()
  const [data, setData] = useState<MeResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchMe = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/me')
      const json = await res.json()
      if (res.ok) setData(json)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchMe()
  }, [fetchMe])

  const handleSuccess = async () => {
    await modal.alert('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว')
    fetchMe()
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin w-8 h-8 border-4 border-ev7-500 border-t-transparent rounded-full" />
      </div>
    )
  }

  if (!data) {
    return <p className="text-center text-gray-500 py-12">โหลดข้อมูลบัญชีไม่สำเร็จ</p>
  }

  const { admin, password_policy } = data

  const rows = [
    { icon: User, label: 'ชื่อผู้ใช้', value: admin.username, mono: true },
    { icon: User, label: 'ชื่อ-นามสกุล', value: admin.name },
    {
      icon: ShieldCheck,
      label: 'สิทธิ์',
      value:
        admin.role === 'SUPER_ADMIN'
          ? 'SUPER_ADMIN — จัดการผู้ใช้ได้'
          : 'ADMIN — ใช้งานระบบได้ แต่จัดการผู้ใช้ไม่ได้',
    },
    { icon: Clock, label: 'เข้าสู่ระบบล่าสุด', value: formatDateTime(admin.last_login_at) },
    { icon: KeyRound, label: 'เปลี่ยนรหัสผ่านล่าสุด', value: formatDateTime(admin.password_changed_at) },
    { icon: CalendarPlus, label: 'สร้างบัญชีเมื่อ', value: formatDateTime(admin.created_at) },
  ]

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">โปรไฟล์</h1>
        <p className="text-gray-500 text-sm">ข้อมูลบัญชีและการตั้งค่าความปลอดภัยของคุณ</p>
      </div>

      <div className="stat-card p-6">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-16 h-16 rounded-2xl gradient-bg flex items-center justify-center text-white text-2xl font-bold">
            {admin.name.charAt(0)}
          </div>
          <div>
            <div className="text-xl font-bold text-gray-900">{admin.name}</div>
            <div className="flex items-center gap-2 mt-1">
              <span className="font-mono text-sm text-gray-500">{admin.username}</span>
              {admin.status === 'ACTIVE' ? (
                <span className="badge badge-success">ใช้งานได้</span>
              ) : (
                <span className="badge badge-danger">ระงับอยู่</span>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 border-t border-gray-100 pt-5">
          {rows.map((row) => (
            <div key={row.label} className="flex items-start gap-3">
              <row.icon className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs text-gray-400">{row.label}</div>
                <div className={`text-sm text-gray-900 ${row.mono ? 'font-mono' : ''}`}>
                  {row.value}
                </div>
              </div>
            </div>
          ))}
        </div>

        {password_policy.max_age_days > 0 && (
          <div
            className={`mt-5 rounded-xl p-3 text-sm border ${
              (password_policy.days_left ?? 0) <= 7
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-gray-50 border-gray-200 text-gray-600'
            }`}
          >
            นโยบายของระบบกำหนดให้เปลี่ยนรหัสผ่านทุก {password_policy.max_age_days} วัน
            {password_policy.days_left !== null &&
              (password_policy.days_left > 0
                ? ` — รหัสปัจจุบันเหลืออีก ${password_policy.days_left} วัน`
                : ' — รหัสปัจจุบันหมดอายุแล้ว')}
          </div>
        )}
      </div>

      <div className="stat-card p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-1">เปลี่ยนรหัสผ่าน</h2>
        <p className="text-sm text-gray-500 mb-4">
          เปลี่ยนได้ทุกเมื่อ ต้องกรอกรหัสผ่านที่ใช้อยู่ปัจจุบันเพื่อยืนยันตัวตน
        </p>
        <ChangePasswordForm username={admin.username} onSuccess={handleSuccess} />
      </div>
    </div>
  )
}
