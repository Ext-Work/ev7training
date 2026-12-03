'use client'

import { useSession, signOut } from 'next-auth/react'
import Link from 'next/link'
import { KeyRound, ArrowLeft } from 'lucide-react'
import ChangePasswordForm from '@/components/admin/ChangePasswordForm'

/**
 * หน้าบังคับเปลี่ยนรหัสผ่าน — แยกจาก /admin/profile เพราะหน้านี้ไม่มีแถบเมนู
 * ผู้ใช้ที่ถูกบังคับจะไปไหนไม่ได้จนกว่าจะเปลี่ยนเสร็จ
 */
export default function ChangePasswordPage() {
  const { data: session, update } = useSession()

  const forced = (session?.user as { must_change_password?: boolean } | undefined)?.must_change_password
  const username = session?.user?.email

  const handleSuccess = async () => {
    // ล้างธง must_change_password ใน token ไม่งั้น proxy จะเด้งกลับมาหน้านี้อีก
    // ต้องส่ง object เข้าไปด้วย เรียก update() เปล่า ๆ จะไม่ไปกระตุ้น jwt callback
    await update({ must_change_password: false })

    // ยืนยันว่า token อัปเดตจริง ถ้ายังไม่หาย ให้ออกจากระบบไปล็อกอินใหม่
    const fresh = await fetch('/api/auth/session').then((r) => r.json()).catch(() => null)
    if (fresh?.user?.must_change_password) {
      await signOut({ redirectTo: '/admin/login' })
      return
    }

    // โหลดหน้าใหม่ทั้งหน้า เพราะ proxy อ่านสิทธิ์จาก cookie ของ request
    // การนำทางฝั่ง client อาจวิ่งไปก่อน cookie รอบใหม่แล้วโดนเด้งกลับ
    window.location.href = '/admin'
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl gradient-bg flex items-center justify-center mx-auto mb-3">
            <KeyRound className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">เปลี่ยนรหัสผ่าน</h1>
          <p className="text-gray-500 text-sm mt-1">
            {username ? `บัญชี ${username}` : 'บัญชีผู้ดูแลระบบ'}
          </p>
        </div>

        <div className="stat-card p-6">
          {forced && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 text-amber-800 text-sm">
              ต้องเปลี่ยนรหัสผ่านก่อนจึงจะใช้งานส่วนอื่นได้ อาจเป็นเพราะเพิ่งถูกรีเซ็ตรหัสให้
              หรือรหัสเดิมหมดอายุตามนโยบาย
            </div>
          )}

          <ChangePasswordForm username={username} onSuccess={handleSuccess} />
        </div>

        {!forced && (
          <div className="text-center mt-4">
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700"
            >
              <ArrowLeft className="w-4 h-4" />
              กลับหน้าแดชบอร์ด
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
