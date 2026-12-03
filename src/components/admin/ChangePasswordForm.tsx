'use client'

import { useState } from 'react'
import { Loader2, Shuffle, Copy, Check } from 'lucide-react'
import PasswordInput from '@/components/ui/PasswordInput'
import {
  PASSWORD_RULES,
  generateStrongPassword,
  validatePassword,
} from '@/lib/password'

interface Props {
  /** ใช้ตรวจว่ารหัสใหม่ไม่มีชื่อผู้ใช้อยู่ข้างใน */
  username?: string | null
  /** เรียกเมื่อเปลี่ยนรหัสสำเร็จ — หน้าที่ใช้ฟอร์มนี้เป็นคนตัดสินใจว่าจะพาไปไหนต่อ */
  onSuccess: () => void | Promise<void>
}

export default function ChangePasswordForm({ username, onSuccess }: Props) {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [copied, setCopied] = useState(false)

  /** สุ่มรหัสให้ แล้วเปิดเผยตัวอักษรทันที ไม่งั้นผู้ใช้จะไม่เห็นว่าได้อะไรมา */
  const randomize = () => {
    const generated = generateStrongPassword()
    setForm({ ...form, next: generated, confirm: generated })
    setShowNew(true)
    setError('')
  }

  const copyNew = async () => {
    if (!form.next) return
    try {
      await navigator.clipboard.writeText(form.next)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('คัดลอกไม่สำเร็จ กรุณาเลือกข้อความแล้วคัดลอกเอง')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (form.next !== form.confirm) {
      setError('รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน')
      return
    }
    if (form.next === form.current) {
      setError('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม')
      return
    }
    const weak = validatePassword(form.next, username)
    if (weak) {
      setError(weak)
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: form.current, new_password: form.next }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'เปลี่ยนรหัสผ่านไม่สำเร็จ')
        return
      }
      setForm({ current: '', next: '', confirm: '' })
      await onSuccess()
    } catch {
      setError('เกิดข้อผิดพลาดในการเชื่อมต่อ')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">รหัสผ่านเดิม *</label>
          <PasswordInput
            value={form.current}
            onChange={(e) => setForm({ ...form, current: e.target.value })}
            className="input-field font-mono"
            placeholder="รหัสผ่านที่ใช้อยู่ตอนนี้"
            autoComplete="current-password"
            required
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-sm font-semibold text-gray-700">รหัสผ่านใหม่ *</label>
            <button
              type="button"
              onClick={randomize}
              className="inline-flex items-center gap-1 text-xs font-semibold text-ev7-600 hover:text-ev7-800"
            >
              <Shuffle className="w-3.5 h-3.5" />
              สุ่มรหัสให้
            </button>
          </div>
          <PasswordInput
            value={form.next}
            onChange={(e) => setForm({ ...form, next: e.target.value })}
            className="input-field font-mono"
            placeholder="อย่างน้อย 12 ตัวอักษร"
            autoComplete="new-password"
            required
            show={showNew}
            onShowChange={setShowNew}
            extraActions={
              form.next ? (
                <button
                  type="button"
                  onClick={copyNew}
                  tabIndex={-1}
                  title="คัดลอก"
                  className="p-1.5 rounded-lg text-gray-400 hover:text-ev7-600 hover:bg-gray-100"
                >
                  {copied ? <Check className="w-4 h-4 text-ev7-600" /> : <Copy className="w-4 h-4" />}
                </button>
              ) : null
            }
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">ยืนยันรหัสผ่านใหม่ *</label>
          <PasswordInput
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            className="input-field font-mono"
            placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง"
            autoComplete="new-password"
            required
            show={showNew}
            onShowChange={setShowNew}
          />
        </div>

        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
          <p className="text-sm font-semibold text-gray-700 mb-2">รหัสผ่านที่ดีควรเป็นแบบนี้</p>
          <ul className="space-y-1">
            {PASSWORD_RULES.map((rule) => (
              <li key={rule} className="text-xs text-gray-600 flex gap-2">
                <span className="text-ev7-500 shrink-0">•</span>
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full py-3">
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              กำลังบันทึก...
            </>
          ) : (
            'เปลี่ยนรหัสผ่าน'
          )}
        </button>
      </form>
    </>
  )
}
