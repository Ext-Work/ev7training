'use client'

import { useState, useEffect, useCallback } from 'react'
import { Award, Search, XCircle, AlertCircle, Download } from 'lucide-react'
import * as XLSX from 'xlsx'
import { formatDate } from '@/lib/utils'
import { useModal } from '@/components/ui/ModalProvider'

interface Certificate {
  id: string
  certificate_no: string
  score: number
  issued_at: string
  status: string
  revoked_at: string | null
  revoked_reason: string | null
  driver: {
    full_name: string
    national_id_masked: string
    case_id: string | null
    car_model: string | null
    project_type: string | null
  }
}

export default function CertificatesPage() {
  const modal = useModal()
  const [certs, setCerts] = useState<Certificate[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [revoking, setRevoking] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    return params
  }, [search])

  const fetchCerts = useCallback(async () => {
    setLoading(true)
    try {
      const params = buildQuery()
      params.set('page', page.toString())
      params.set('limit', '10')

      const res = await fetch(`/api/admin/certificates?${params}`)
      const data = await res.json()
      setCerts(data.certificates || [])
      setTotal(data.pagination?.total || 0)
      setTotalPages(data.pagination?.totalPages || 1)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [buildQuery, page])

  useEffect(() => {
    const timer = setTimeout(fetchCerts, 300)
    return () => clearTimeout(timer)
  }, [fetchCerts])

  const handleRevoke = async (id: string) => {
    const isConfirm = await modal.confirm('ต้องการเพิกถอน Certificate นี้?', 'เพิกถอน Certificate')
    if (!isConfirm) return
    setRevoking(id)
    try {
      await fetch('/api/admin/certificates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'revoke' }),
      })
      fetchCerts()
    } finally {
      setRevoking(null)
    }
  }

  // export ดึงทุกแถวที่ตรงคำค้น ไม่ใช่แค่หน้าที่เปิดอยู่
  const handleExport = async () => {
    setExporting(true)
    try {
      const params = buildQuery()
      params.set('all', '1')
      const res = await fetch(`/api/admin/certificates?${params}`)
      const json = await res.json()
      const rows: Certificate[] = json.certificates || []

      if (rows.length === 0) {
        await modal.alert('ไม่มีข้อมูลสำหรับ export')
        return
      }

      const data = rows.map(c => ({
        'Case ID': c.driver.case_id || '-',
        'โครงการ': c.driver.project_type || '-',
        'ชื่อ-นามสกุล': c.driver.full_name,
        'เลขบัตรประชาชน': c.driver.national_id_masked,
        'รุ่นรถ': c.driver.car_model || '-',
        'เลข Certificate': c.certificate_no,
        'คะแนน': Math.round(c.score) + '%',
        'วันที่ออก': formatDate(c.issued_at),
        'สถานะ': c.status === 'VALID' ? 'ใช้งานได้' : 'เพิกถอน'
      }))

      const ws = XLSX.utils.json_to_sheet(data)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Certificates')
      XLSX.writeFile(wb, `Certificates_${new Date().toISOString().split('T')[0]}.xlsx`)
    } catch (err) {
      console.error(err)
      await modal.alert('export ข้อมูลไม่สำเร็จ')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">จัดการ Certificate</h1>
        <p className="text-gray-500 text-sm">ใบรับรองทั้งหมด {total} ใบ</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="ค้นหาเลข Certificate, ชื่อ, เลขบัตร, Case ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="input-field pl-10"
          />
        </div>
        <button
          onClick={handleExport}
          disabled={exporting}
          className="btn-secondary whitespace-nowrap hidden sm:flex disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Download className="w-4 h-4 mr-2" />
          {exporting ? 'กำลัง export...' : 'Export Excel'}
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin w-8 h-8 border-4 border-ev7-500 border-t-transparent rounded-full" />
        </div>
      ) : certs.length === 0 ? (
        <div className="text-center py-12 stat-card">
          <Award className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">ไม่พบ Certificate</p>
        </div>
      ) : (
        <div className="table-container table-nowrap">
          <table>
            <thead>
              <tr>
                <th>เลข Certificate</th>
                <th>Case ID</th>
                <th>โครงการ</th>
                <th>ชื่อ</th>
                <th className="hidden sm:table-cell">เลขบัตรฯ</th>
                <th className="hidden md:table-cell">รุ่นรถ</th>
                <th className="hidden sm:table-cell">คะแนน</th>
                <th className="hidden md:table-cell">วันที่ออก</th>
                <th>สถานะ</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {certs.map((c) => (
                <tr key={c.id}>
                  <td className="font-mono text-sm font-semibold">{c.certificate_no}</td>
                  <td className="font-mono text-sm font-semibold text-ev7-600">{c.driver.case_id || '-'}</td>
                  <td>
                    {c.driver.project_type ? (
                      <span className="bg-blue-50 text-blue-600 px-2 py-1 rounded text-xs font-semibold">{c.driver.project_type}</span>
                    ) : (
                      <span className="text-gray-400 text-sm">-</span>
                    )}
                  </td>
                  <td className="font-medium">{c.driver.full_name}</td>
                  <td className="hidden sm:table-cell font-mono text-sm text-gray-500">{c.driver.national_id_masked}</td>
                  <td className="hidden md:table-cell text-sm">{c.driver.car_model || '-'}</td>
                  <td className="hidden sm:table-cell">{Math.round(c.score)}%</td>
                  <td className="hidden md:table-cell text-sm">{formatDate(c.issued_at)}</td>
                  <td>
                    <span className={`badge ${c.status === 'VALID' ? 'badge-success' : 'badge-danger'}`}>
                      {c.status === 'VALID' ? 'ใช้งานได้' : 'เพิกถอน'}
                    </span>
                  </td>
                  <td>
                    {c.status === 'VALID' && (
                      <button
                        onClick={() => handleRevoke(c.id)}
                        disabled={revoking === c.id}
                        /*
                          flex (ไม่ใช่ inline) + w-fit + p-0.5 ทำให้ปุ่มสูง 24px และไม่มี
                          ช่องว่างใต้เส้นฐานแบบ element แนว inline ความสูงแถวจึงถูกกำหนด
                          ด้วย badge สถานะ (26px) เท่ากันทุกแถว ไม่ว่าจะมีปุ่มหรือไม่
                          ของเดิมปุ่มเป็น inline + p-1 สูง 28px บวกช่องว่างใต้เส้นฐาน
                          ทำให้แถวสูง 55px ไม่เท่าตารางอื่นในระบบ
                        */
                        className="flex w-fit text-red-500 hover:text-red-700 transition-colors p-0.5"
                        title="เพิกถอน"
                      >
                        <XCircle className="w-5 h-5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination component */}
      {!loading && certs.length > 0 && totalPages > 1 && (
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
  )
}
