'use client'

import { useState } from 'react'
import { X } from 'lucide-react'

interface TagInputProps {
  /** ค่าที่เก็บจริง — สตริงคั่นด้วย comma เช่น "EV7,GRAB" */
  value: string
  onChange: (next: string) => void
  /** ตัวเลือกแนะนำใน datalist */
  options?: string[]
  /** ต้องไม่ซ้ำกับ TagInput ตัวอื่นในหน้าเดียวกัน */
  datalistId: string
  placeholder?: string
  /** sm = ใช้ในแถบแก้ไขหัวหน้ารายละเอียดหลักสูตร */
  size?: 'md' | 'sm'
}

function toList(value: string): string[] {
  return value.split(',').map(v => v.trim()).filter(Boolean)
}

export default function TagInput({
  value,
  onChange,
  options = [],
  datalistId,
  placeholder,
  size = 'md',
}: TagInputProps) {
  const [draft, setDraft] = useState('')
  const tags = toList(value)

  const addTag = () => {
    const tag = draft.trim()
    if (!tag) return
    // กันซ้ำแบบไม่สนตัวพิมพ์ ให้ตรงกับเกณฑ์จับคู่หลักสูตรฝั่ง server
    if (!tags.some(t => t.toLowerCase() === tag.toLowerCase())) {
      onChange([...tags, tag].join(','))
    }
    setDraft('')
  }

  const removeTag = (tag: string) => {
    onChange(tags.filter(t => t !== tag).join(','))
  }

  const inputClass = size === 'sm' ? 'input-field text-sm flex-1' : 'input-field flex-1'
  const buttonClass = size === 'sm' ? 'btn-secondary px-3 py-1.5 text-sm' : 'btn-secondary px-4 py-2'

  return (
    <>
      <div className="flex flex-wrap gap-2 mb-2">
        {tags.map(tag => (
          <span
            key={tag}
            className="bg-ev7-50 border border-ev7-200 text-ev7-600 px-2 py-1 rounded flex items-center gap-1 text-sm"
          >
            {tag}
            <button type="button" onClick={() => removeTag(tag)} className="hover:text-ev7-800">
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          className={inputClass}
          placeholder={placeholder}
          list={datalistId}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addTag()
            }
          }}
        />
        <button type="button" onClick={addTag} className={buttonClass}>
          เพิ่ม
        </button>
      </div>
      <datalist id={datalistId}>
        {options.map(option => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </>
  )
}
