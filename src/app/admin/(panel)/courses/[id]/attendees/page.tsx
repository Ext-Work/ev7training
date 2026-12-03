'use client'

import { useState, useEffect, useCallback, use } from 'react'
import Link from 'next/link'
import { ArrowLeft, Search } from 'lucide-react'
import { useModal } from '@/components/ui/ModalProvider'
import { formatDate } from '@/lib/utils'

interface Attendee {
  id: string
  passed: boolean
  score: number | null
  completed_at: string | null
  created_at: string
  driver: {
    id: string
    full_name: string
    /** มาสก์มาจาก server แล้ว — ค่าเต็มไม่ถูกส่งมาที่เบราว์เซอร์ */
    national_id_masked: string
  }
}

export default function AttendeesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: courseId } = use(params)
  const modal = useModal()

  const [courseTitle, setCourseTitle] = useState('')
  const [attendees, setAttendees] = useState<Attendee[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  const fetchAttendees = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      params.set('page', page.toString())
      params.set('limit', '10')

      const res = await fetch(`/api/admin/courses/${courseId}/attendees?${params}`)
      const data = await res.json()
      setCourseTitle(data.course?.title || '')
      setAttendees(data.attendees || [])
      setTotal(data.pagination?.total || 0)
      setTotalPages(data.pagination?.totalPages || 1)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [courseId, search, page])

  useEffect(() => {
    const timer = setTimeout(fetchAttendees, 300)
    return () => clearTimeout(timer)
  }, [fetchAttendees])

  const togglePassedStatus = async (driverId: string, currentPassed: boolean) => {
    if (!(await modal.confirm('ยืนยันการเปลี่ยนสถานะ', `ต้องการเปลี่ยนสถานะเป็น "${currentPassed ? 'กำลังเรียน' : 'ผ่านแล้ว'}" ใช่หรือไม่?`))) return

    try {
      await fetch(`/api/admin/courses/${courseId}/attendees`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driver_id: driverId, passed: !currentPassed }),
      })
      fetchAttendees()
    } catch (err) {
      console.error(err)
      await modal.alert('เกิดข้อผิดพลาดในการอัปเดตสถานะ')
    }
  }

  return (
    <div className="space-y-6 animate-fade-in relative pb-16">
      <Link href="/admin/courses" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-900 transition-colors">
        <ArrowLeft className="w-5 h-5" />
        กลับไปจัดการหลักสูตร
      </Link>

      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">ผู้เข้าอบรมหลักสูตร</h1>
        <h2 className="text-xl text-ev7-600 font-semibold">{courseTitle}</h2>
      </div>

      <div className="stat-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="relative w-full sm:max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="ค้นหาชื่อผู้เข้าอบรม หรือ เลขบัตรประชาชน..."
              value={search}
              onChange={e => {
                setSearch(e.target.value)
                setPage(1)
              }}
              className="input-field pl-10"
            />
          </div>
          <div className="text-sm font-semibold text-gray-600">
            รวม {total} คน
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin w-8 h-8 border-4 border-ev7-500 border-t-transparent rounded-full" />
          </div>
        ) : attendees.length === 0 ? (
          <p className="text-center text-gray-500 py-8 bg-gray-50 rounded-xl border border-dashed border-gray-200">
            ไม่พบผู้เข้าเรียน
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-sm text-gray-500">
                  <th className="pb-3 font-medium whitespace-nowrap">ชื่อคนขับ</th>
                  <th className="pb-3 font-medium whitespace-nowrap">สถานะ</th>
                  <th className="pb-3 font-medium whitespace-nowrap">คะแนน</th>
                  <th className="pb-3 font-medium whitespace-nowrap">เข้าเรียนล่าสุด</th>
                  <th className="pb-3 font-medium text-right whitespace-nowrap">อัปเดตสถานะ</th>
                </tr>
              </thead>
              <tbody className="text-sm text-gray-700">
                {attendees.map(a => (
                  <tr key={a.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
                    <td className="py-4 whitespace-nowrap">
                      <div className="font-semibold text-gray-900">{a.driver.full_name}</div>
                      <div className="text-xs text-gray-500 font-mono">{a.driver.national_id_masked}</div>
                    </td>
                    <td className="py-4 whitespace-nowrap">
                      <span className={`badge ${a.passed ? 'badge-success' : 'bg-amber-100 text-amber-700'}`}>
                        {a.passed ? 'ผ่านแล้ว' : 'กำลังเรียน'}
                      </span>
                    </td>
                    <td className="py-4 font-semibold whitespace-nowrap">{a.score ?? 0}%</td>
                    <td className="py-4 text-xs text-gray-400 whitespace-nowrap">
                      {formatDate(a.completed_at ?? a.created_at)}
                    </td>
                    <td className="py-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => togglePassedStatus(a.driver.id, a.passed)}
                        className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition-all shadow-sm ${
                          a.passed
                            ? 'bg-amber-100 hover:bg-amber-200 text-amber-700'
                            : 'bg-ev7-500 hover:bg-ev7-600 text-white'
                        }`}
                      >
                        {a.passed ? 'ปรับเป็น "กำลังเรียน"' : 'ให้ "ผ่าน" ทันที'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination component */}
        {!loading && attendees.length > 0 && totalPages > 1 && (
          <div className="flex items-center justify-between mt-6">
            <div className="text-sm text-gray-500">
              แสดงหน้า {page} จากทั้งหมด {totalPages} หน้า
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                ก่อนหน้า
              </button>
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => {
                  if (p === 1 || p === totalPages || (p >= page - 1 && p <= page + 1)) {
                    return (
                      <button
                        key={p}
                        onClick={() => setPage(p)}
                        className={`w-10 h-10 rounded-lg text-sm font-medium transition-colors ${
                          page === p
                            ? 'bg-ev7-500 text-white'
                            : 'hover:bg-gray-50 text-gray-700'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  }
                  if (p === 2 && page > 3) return <span key={p} className="text-gray-400">...</span>;
                  if (p === totalPages - 1 && page < totalPages - 2) return <span key={p} className="text-gray-400">...</span>;
                  return null;
                })}
              </div>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
