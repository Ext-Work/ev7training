'use client'

import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /**
   * ส่งมาเมื่อต้องการคุมสถานะเปิด/ปิดจากข้างนอก เช่น ให้ปุ่มสุ่มรหัสเปิดเผยทั้งสองช่องพร้อมกัน
   * ไม่ส่ง = คอมโพเนนต์เก็บสถานะเอง
   */
  show?: boolean
  onShowChange?: (next: boolean) => void
  /** ปุ่มเสริมที่วางซ้ายของปุ่มตา เช่น ปุ่มคัดลอก */
  extraActions?: ReactNode
}

/**
 * ช่องกรอกรหัสผ่านพร้อมปุ่มตาเปิด-ปิด
 *
 * ทำเป็นคอมโพเนนต์กลางเพราะมีช่องรหัสผ่านอยู่หลายหน้า (ล็อกอินแอดมิน ล็อกอินคนขับ
 * และฟอร์มเปลี่ยนรหัส) จะได้ไม่ต้องเขียน logic ซ้ำและได้หน้าตาเหมือนกันทุกที่
 */
export default function PasswordInput({
  className = 'input-field',
  show,
  onShowChange,
  extraActions,
  ...inputProps
}: PasswordInputProps) {
  const [internalShow, setInternalShow] = useState(false)
  const isControlled = show !== undefined
  const visible = isControlled ? show : internalShow

  const toggle = () => {
    const next = !visible
    if (isControlled) onShowChange?.(next)
    else setInternalShow(next)
  }

  return (
    <div className="relative">
      <input
        {...inputProps}
        type={visible ? 'text' : 'password'}
        className={`${className} ${extraActions ? 'pr-20' : 'pr-12'}`}
      />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
        {extraActions}
        <button
          type="button"
          onClick={toggle}
          tabIndex={-1}
          aria-label={visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
          title={visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
          className="p-1.5 rounded-lg text-gray-400 hover:text-ev7-600 hover:bg-gray-100 transition-colors"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  )
}
