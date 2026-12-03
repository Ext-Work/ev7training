'use client'

import { useEffect, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'

const BE_OFFSET = 543

const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
]
const THAI_WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']

interface BuddhistDateInputProps {
  /** ค่า ISO ค.ศ. "YYYY-MM-DD" — รูปแบบเดียวกับ <input type="date"> เดิม */
  value: string
  /** ส่งกลับเป็น ISO ค.ศ. คืน '' เมื่อยังกรอกไม่ครบหรือไม่ใช่วันที่จริง */
  onChange: (isoDate: string) => void
  className?: string
  required?: boolean
  id?: string
}

/** "1985-03-15" → "15/03/2528" */
function isoToBuddhistText(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
  if (!m) return ''
  const [, year, month, day] = m
  return `${day}/${month}/${Number(year) + BE_OFFSET}`
}

/**
 * "15/03/2528" → "1985-03-15" — คืน '' ถ้ายังไม่ครบ 8 หลักหรือไม่ใช่วันที่จริง
 *
 * รับปีที่มากกว่า 2400 เป็น พ.ศ. นอกนั้นถือเป็น ค.ศ. ใช้เกณฑ์เดียวกับ
 * ตัวอ่านไฟล์ Excel ในหน้านำเข้าคนขับ จะได้ไม่ตีความต่างกันคนละแบบ
 */
function buddhistTextToIso(text: string): string {
  const digits = text.replace(/\D/g, '')
  if (digits.length !== 8) return ''

  const day = Number(digits.slice(0, 2))
  const month = Number(digits.slice(2, 4))
  const yearInput = Number(digits.slice(4))
  const year = yearInput > 2400 ? yearInput - BE_OFFSET : yearInput

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1) return ''

  const iso = toIso(year, month - 1, day)
  const parsed = new Date(`${iso}T00:00:00Z`)
  // ตรวจว่าเป็นวันที่มีอยู่จริง เช่น 31/02 จะไม่ผ่าน
  if (isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) return ''

  return iso
}

function toIso(year: number, monthIndex: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** ใส่ "/" ให้อัตโนมัติระหว่างพิมพ์ */
function formatWhileTyping(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 2) return d
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
}

/**
 * ช่องกรอกวันที่แบบปี พ.ศ. — พิมพ์เองก็ได้ เลือกจากปฏิทินก็ได้
 *
 * ใช้แทน <input type="date"> ซึ่งเป็นตัวควบคุมของเบราว์เซอร์ที่บังคับปฏิทิน ค.ศ.
 * และสั่งให้แสดงปี พ.ศ. ไม่ได้ ตัวนี้รับ–ส่งค่าเป็น ISO ค.ศ. เหมือนเดิมทุกอย่าง
 * การแปลงเกิดเฉพาะตอนแสดงผลกับตอนรับค่าที่พิมพ์ ฝั่ง API และฐานข้อมูลไม่ต้องแก้
 */
export default function BuddhistDateInput({
  value,
  onChange,
  className = 'input-field',
  required,
  id,
}: BuddhistDateInputProps) {
  const [text, setText] = useState(() => isoToBuddhistText(value))
  const [lastValue, setLastValue] = useState(value)
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const today = new Date()
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : null
  const [view, setView] = useState(() => ({
    year: selected ? selected.getFullYear() : today.getFullYear(),
    month: selected ? selected.getMonth() : today.getMonth(),
  }))

  // รับค่าที่เปลี่ยนจากข้างนอก (ฟอร์มโหลดข้อมูลเสร็จ / กดรีเซ็ตฟอร์ม)
  // แต่ไม่ไปทับข้อความที่ผู้ใช้กำลังพิมพ์ค้างอยู่
  // ใช้วิธีปรับ state ตอน render ตามที่ React แนะนำ แทนการ setState ใน useEffect
  if (value !== lastValue) {
    setLastValue(value)
    if (buddhistTextToIso(text) !== value) {
      setText(isoToBuddhistText(value))
    }
  }

  // ปิดปฏิทินเมื่อคลิกข้างนอกหรือกด Esc
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const handleChange = (raw: string) => {
    const next = formatWhileTyping(raw)
    setText(next)
    onChange(buddhistTextToIso(next))
  }

  const openCalendar = () => {
    // เปิดปฏิทินที่เดือนของค่าปัจจุบัน ถ้ายังไม่มีค่าก็เปิดที่เดือนปัจจุบัน
    const base = selected ?? today
    setView({ year: base.getFullYear(), month: base.getMonth() })
    setOpen(o => !o)
  }

  const pickDay = (day: number) => {
    const iso = toIso(view.year, view.month, day)
    setText(isoToBuddhistText(iso))
    onChange(iso)
    setOpen(false)
  }

  const shiftMonth = (delta: number) => {
    setView(v => {
      const d = new Date(v.year, v.month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  }

  const showError = text.length > 0 && !buddhistTextToIso(text)

  const firstWeekday = new Date(view.year, view.month, 1).getDay()
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate()
  const yearOptions: number[] = []
  for (let y = today.getFullYear() + 1; y >= today.getFullYear() - 100; y--) yearOptions.push(y)

  const isSelected = (day: number) =>
    !!selected &&
    selected.getFullYear() === view.year &&
    selected.getMonth() === view.month &&
    selected.getDate() === day

  const isToday = (day: number) =>
    today.getFullYear() === view.year &&
    today.getMonth() === view.month &&
    today.getDate() === day

  return (
    <div className="relative" ref={containerRef}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={text}
        onChange={e => handleChange(e.target.value)}
        placeholder="วว/ดด/ปปปป (พ.ศ.)"
        maxLength={10}
        required={required}
        pattern="\d{2}/\d{2}/\d{4}"
        title="กรอกเป็น วว/ดด/ปปปป ปีเป็น พ.ศ. เช่น 15/03/2528"
        className={`${className} pr-10`}
        autoComplete="off"
      />
      <button
        type="button"
        onClick={openCalendar}
        aria-label="เปิดปฏิทิน"
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-gray-400 hover:text-ev7-600 hover:bg-gray-100 transition-colors"
      >
        <Calendar className="w-4 h-4" />
      </button>

      {showError && (
        <p className="text-xs text-red-500 mt-1">
          กรอกเป็น วว/ดด/ปปปป ปี พ.ศ. เช่น 15/03/2528
        </p>
      )}

      {open && (
        <div className="absolute z-50 mt-2 w-[18rem] bg-white rounded-xl shadow-xl border border-gray-100 p-3 animate-fade-in">
          {/* เลือกเดือน / ปี พ.ศ. */}
          <div className="flex items-center gap-1 mb-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="เดือนก่อนหน้า"
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              value={view.month}
              onChange={e => setView(v => ({ ...v, month: Number(e.target.value) }))}
              aria-label="เดือน"
              className="flex-1 text-sm font-semibold rounded-lg border border-gray-200 px-2 py-1.5 bg-white"
            >
              {THAI_MONTHS.map((name, i) => (
                <option key={name} value={i}>{name}</option>
              ))}
            </select>
            <select
              value={view.year}
              onChange={e => setView(v => ({ ...v, year: Number(e.target.value) }))}
              aria-label="ปี พ.ศ."
              className="w-24 text-sm font-semibold rounded-lg border border-gray-200 px-2 py-1.5 bg-white"
            >
              {yearOptions.map(y => (
                <option key={y} value={y}>{y + BE_OFFSET}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="เดือนถัดไป"
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 mb-1">
            {THAI_WEEKDAYS.map(d => (
              <div key={d} className="text-center text-[11px] font-semibold text-gray-400 py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {Array.from({ length: firstWeekday }, (_, i) => <div key={`pad-${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => (
              <button
                key={day}
                type="button"
                onClick={() => pickDay(day)}
                className={`h-8 rounded-lg text-sm transition-colors ${
                  isSelected(day)
                    ? 'bg-ev7-500 text-white font-semibold'
                    : isToday(day)
                      ? 'text-ev7-600 font-semibold hover:bg-gray-100'
                      : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                {day}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
