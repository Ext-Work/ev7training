'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Edit2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import BuddhistDateInput from '@/components/ui/BuddhistDateInput'

const EMPTY_FORM = {
  case_id: '',
  full_name: '',
  national_id: '',
  date_of_birth: '',
  phone: '',
  car_model: '',
  project_type: '',
  status: 'ACTIVE',
  onboarding_status: 'NOT_STARTED',
}

export default function EditDriverButton({ driverId, carModels }: { driverId: string, carModels: string[] }) {
  const router = useRouter()
  const [showModal, setShowModal] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadingData, setLoadingData] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)

  /**
   * ดึงค่าเต็มตอนกดแก้ไขเท่านั้น — หน้ารายละเอียดถือไว้แค่ค่าที่มาสก์แล้ว
   * เลขบัตรและวันเกิดจึงไม่ติดอยู่ใน payload ของหน้าตั้งแต่แรกโหลด
   */
  const openModal = async () => {
    setError('')
    setForm(EMPTY_FORM)
    setShowModal(true)
    setLoadingData(true)
    try {
      const res = await fetch(`/api/admin/drivers/${driverId}/full`)
      if (!res.ok) throw new Error('โหลดข้อมูลไม่สำเร็จ')
      const { driver } = await res.json()
      setForm({
        case_id: driver.case_id || '',
        full_name: driver.full_name || '',
        national_id: driver.national_id || '',
        date_of_birth: driver.date_of_birth
          ? new Date(driver.date_of_birth).toISOString().split('T')[0]
          : '',
        phone: driver.phone || '',
        car_model: driver.car_model || '',
        project_type: driver.project_type || '',
        status: driver.status,
        onboarding_status: driver.onboarding_status,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่สำเร็จ')
    } finally {
      setLoadingData(false)
    }
  }

  // ปิดฟอร์มแล้วล้างค่าเต็มออกจากหน่วยความจำทันที
  const closeModal = () => {
    setShowModal(false)
    setForm(EMPTY_FORM)
    setError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!form.date_of_birth) {
      setError('กรุณากรอกวันเกิดให้ถูกต้อง (วว/ดด/ปปปป ปี พ.ศ.)')
      return
    }

    setLoading(true)

    try {
      const res = await fetch(`/api/admin/drivers/${driverId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })

      if (!res.ok) {
        const data = await res.json()
        setError(data.error || 'เกิดข้อผิดพลาดในการอัปเดตข้อมูล')
      } else {
        closeModal()
        router.refresh()
      }
    } catch (err: any) {
      setError(err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <button
        onClick={openModal}
        className="btn-secondary py-2 px-3 text-sm flex items-center gap-2"
      >
        <Edit2 className="w-4 h-4" />
        แก้ไขข้อมูล
      </button>

      {showModal && createPortal(
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content max-w-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-6">แก้ไขข้อมูลคนขับ</h2>
            
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4 text-red-700 text-sm">
                {error}
              </div>
            )}
            
            {loadingData ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin w-8 h-8 border-4 border-ev7-500 border-t-transparent rounded-full" />
              </div>
            ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Case ID</label>
                  <input
                    type="text"
                    value={form.case_id}
                    onChange={(e) => setForm({ ...form, case_id: e.target.value })}
                    className="input-field font-mono"
                    placeholder="เลข Case ID"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">ชื่อ-นามสกุล *</label>
                  <input
                    type="text"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className="input-field"
                    placeholder="เช่น สมชาย ใจดี"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">เลขบัตรประชาชน *</label>
                  <input
                    type="text"
                    maxLength={13}
                    value={form.national_id}
                    onChange={(e) => setForm({ ...form, national_id: e.target.value.replace(/\D/g, '') })}
                    className="input-field font-mono"
                    placeholder="เลขบัตร 13 หลัก"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">วันเกิด *</label>
                  <BuddhistDateInput
                    value={form.date_of_birth}
                    onChange={(iso) => setForm({ ...form, date_of_birth: iso })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">เบอร์โทร</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })}
                    className="input-field"
                    placeholder="เช่น 0812345678"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">รุ่นรถ</label>
                  <input
                    type="text"
                    value={form.car_model}
                    onChange={(e) => setForm({ ...form, car_model: e.target.value })}
                    className="input-field"
                    placeholder="เช่น AION Y PLUS"
                    list="car-models-edit"
                  />
                  <datalist id="car-models-edit">
                    {carModels.map(model => (
                      <option key={model} value={model} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">ประเภทโครงการ</label>
                  <input
                    type="text"
                    value={form.project_type}
                    onChange={(e) => setForm({ ...form, project_type: e.target.value })}
                    className="input-field"
                    placeholder="เช่น EV7, GRAB"
                    list="project-types-edit"
                  />
                  <datalist id="project-types-edit">
                    <option value="EV7" />
                    <option value="GRAB" />
                    <option value="Lineman" />
                  </datalist>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">สถานะ</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="input-field"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button type="button" onClick={closeModal} className="btn-secondary flex-1 py-3">
                  ยกเลิก
                </button>
                <button type="submit" disabled={loading || loadingData} className="btn-primary flex-1 py-3">
                  {loading ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                </button>
              </div>
            </form>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
