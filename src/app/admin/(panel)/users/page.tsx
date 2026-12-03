'use client'

import { useState, useEffect, useCallback } from 'react'
import { Plus, Search, ShieldCheck, Pencil, KeyRound, Ban, CheckCircle2, Trash2, Copy, Check, Settings, History } from 'lucide-react'
import { useModal } from '@/components/ui/ModalProvider'
import { formatDateTime } from '@/lib/utils'

interface AdminUser {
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

const EMPTY_CREATE = { username: '', name: '', role: 'ADMIN' as 'ADMIN' | 'SUPER_ADMIN' }

interface AuditLog {
  id: string
  actor_username: string
  action: string
  target_username: string | null
  detail: Record<string, unknown> | null
  created_at: string
}

const ACTION_LABEL: Record<string, string> = {
  CREATE_USER: 'สร้างผู้ใช้',
  UPDATE_USER: 'แก้ไขข้อมูล',
  SUSPEND_USER: 'ระงับการใช้งาน',
  ACTIVATE_USER: 'คืนสิทธิ์',
  DELETE_USER: 'ลบผู้ใช้',
  RESET_PASSWORD: 'รีเซ็ตรหัสผ่าน',
  CHANGE_OWN_PASSWORD: 'เปลี่ยนรหัสผ่านตัวเอง',
  UPDATE_POLICY: 'แก้นโยบายรหัสผ่าน',
}

/** เหลืออีกกี่วันก่อนรหัสหมดอายุ — null = ไม่บังคับเปลี่ยนตามรอบ */
function daysLeft(passwordChangedAt: string, maxAgeDays: number): number | null {
  if (!maxAgeDays || maxAgeDays <= 0) return null
  const ageDays = (Date.now() - new Date(passwordChangedAt).getTime()) / 86400000
  return Math.ceil(maxAgeDays - ageDays)
}

export default function UsersPage() {
  const modal = useModal()

  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState(EMPTY_CREATE)
  const [creating, setCreating] = useState(false)
  const [formError, setFormError] = useState('')

  const [editing, setEditing] = useState<AdminUser | null>(null)
  const [editForm, setEditForm] = useState({ name: '', role: 'ADMIN' as 'ADMIN' | 'SUPER_ADMIN' })
  const [saving, setSaving] = useState(false)

  const [maxAgeDays, setMaxAgeDays] = useState(90)
  const [showPolicy, setShowPolicy] = useState(false)
  const [policyDraft, setPolicyDraft] = useState('90')
  const [savingPolicy, setSavingPolicy] = useState(false)

  const [showAudit, setShowAudit] = useState(false)
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loadingLogs, setLoadingLogs] = useState(false)

  /** รหัสผ่านที่เพิ่งสุ่มได้ — แสดงครั้งเดียว ปิดแล้วดูซ้ำไม่ได้ */
  const [newPassword, setNewPassword] = useState<{ username: string; password: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      params.set('page', page.toString())
      params.set('limit', '10')

      const res = await fetch(`/api/admin/users?${params}`)
      const data = await res.json()
      setUsers(data.users || [])
      setTotal(data.pagination?.total || 0)
      setTotalPages(data.pagination?.totalPages || 1)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [search, page])

  useEffect(() => {
    const timer = setTimeout(fetchUsers, 300)
    return () => clearTimeout(timer)
  }, [fetchUsers])

  const fetchPolicy = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/users/policy')
      const data = await res.json()
      if (res.ok) {
        setMaxAgeDays(data.config.password_max_age_days)
        setPolicyDraft(String(data.config.password_max_age_days))
      }
    } catch (err) {
      console.error(err)
    }
  }, [])

  useEffect(() => {
    fetchPolicy()
  }, [fetchPolicy])

  const savePolicy = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingPolicy(true)
    try {
      const res = await fetch('/api/admin/users/policy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password_max_age_days: Number(policyDraft) }),
      })
      const data = await res.json()
      if (!res.ok) {
        await modal.alert(data.error || 'บันทึกไม่สำเร็จ')
        return
      }
      setMaxAgeDays(data.config.password_max_age_days)
      setShowPolicy(false)
    } finally {
      setSavingPolicy(false)
    }
  }

  const openAudit = async () => {
    setShowAudit(true)
    setLoadingLogs(true)
    try {
      const res = await fetch('/api/admin/users/audit-log?limit=30')
      const data = await res.json()
      setLogs(data.logs || [])
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingLogs(false)
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    setCreating(true)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createForm),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.error || 'สร้างผู้ใช้ไม่สำเร็จ')
        return
      }
      setShowCreate(false)
      setCreateForm(EMPTY_CREATE)
      setNewPassword({ username: data.user.username, password: data.password })
      fetchUsers()
    } catch {
      setFormError('เกิดข้อผิดพลาดในการเชื่อมต่อ')
    } finally {
      setCreating(false)
    }
  }

  const openEdit = (user: AdminUser) => {
    setEditing(user)
    setEditForm({ name: user.name, role: user.role })
    setFormError('')
  }

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setFormError('')
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/users/${editing.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.error || 'บันทึกไม่สำเร็จ')
        return
      }
      setEditing(null)
      fetchUsers()
    } catch {
      setFormError('เกิดข้อผิดพลาดในการเชื่อมต่อ')
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (user: AdminUser) => {
    const next = user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'
    const verb = next === 'SUSPENDED' ? 'ระงับการใช้งาน' : 'คืนสิทธิ์ให้'
    if (!(await modal.confirm(`ต้องการ${verb} "${user.username}" ใช่หรือไม่?`, 'ยืนยัน'))) return

    setBusyId(user.id)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      })
      const data = await res.json()
      if (!res.ok) await modal.alert(data.error || 'ทำรายการไม่สำเร็จ')
      else fetchUsers()
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (user: AdminUser) => {
    const ok = await modal.confirm(
      `ต้องการลบผู้ใช้ "${user.username}" ใช่หรือไม่?\nบัญชีจะเข้าสู่ระบบไม่ได้อีก และชื่อผู้ใช้นี้จะนำกลับมาใช้ซ้ำไม่ได้`,
      'ลบผู้ใช้'
    )
    if (!ok) return

    setBusyId(user.id)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) await modal.alert(data.error || 'ลบไม่สำเร็จ')
      else fetchUsers()
    } finally {
      setBusyId(null)
    }
  }

  const handleResetPassword = async (user: AdminUser) => {
    const ok = await modal.confirm(
      `ต้องการรีเซ็ตรหัสผ่านของ "${user.username}" ใช่หรือไม่?\nรหัสเดิมจะใช้ไม่ได้ทันที`,
      'รีเซ็ตรหัสผ่าน'
    )
    if (!ok) return

    setBusyId(user.id)
    try {
      const res = await fetch(`/api/admin/users/${user.id}/reset-password`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) await modal.alert(data.error || 'รีเซ็ตไม่สำเร็จ')
      else {
        setNewPassword({ username: data.username, password: data.password })
        fetchUsers()
      }
    } finally {
      setBusyId(null)
    }
  }

  const copyPassword = async () => {
    if (!newPassword) return
    try {
      await navigator.clipboard.writeText(newPassword.password)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      await modal.alert('คัดลอกไม่สำเร็จ กรุณาเลือกข้อความแล้วคัดลอกเอง')
    }
  }

  const roleBadge = (role: AdminUser['role']) =>
    role === 'SUPER_ADMIN' ? (
      <span className="badge border border-ev7-200 bg-ev7-50 text-ev7-700">SUPER_ADMIN</span>
    ) : (
      <span className="badge badge-gray">ADMIN</span>
    )

  return (
    <>
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">จัดการผู้ใช้</h1>
            <p className="text-gray-500 text-sm">ผู้ดูแลระบบทั้งหมด {total} บัญชี</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={openAudit} className="btn-secondary text-sm py-2 px-4" title="ประวัติการใช้งาน">
              <History className="w-4 h-4" />
              ประวัติ
            </button>
            <button onClick={() => setShowPolicy(true)} className="btn-secondary text-sm py-2 px-4" title="ตั้งค่าความปลอดภัย">
              <Settings className="w-4 h-4" />
              นโยบายรหัสผ่าน
            </button>
            <button onClick={() => { setCreateForm(EMPTY_CREATE); setFormError(''); setShowCreate(true) }} className="btn-primary text-sm py-2 px-4">
              <Plus className="w-4 h-4" />
              เพิ่มผู้ใช้
            </button>
          </div>
        </div>

        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="ค้นหาชื่อผู้ใช้ หรือ ชื่อ-นามสกุล..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="input-field pl-10"
          />
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin w-8 h-8 border-4 border-ev7-500 border-t-transparent rounded-full" />
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-12 stat-card">
            <ShieldCheck className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500">ไม่พบผู้ใช้</p>
          </div>
        ) : (
          <div className="table-container table-nowrap">
            <table>
              <thead>
                <tr>
                  <th>ชื่อผู้ใช้</th>
                  <th>ชื่อ-นามสกุล</th>
                  <th>สิทธิ์</th>
                  <th>สถานะ</th>
                  <th>เข้าสู่ระบบล่าสุด</th>
                  <th>เปลี่ยนรหัสล่าสุด</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td className="font-mono text-sm font-semibold text-ev7-600">{user.username}</td>
                    <td className="font-medium">{user.name}</td>
                    <td>{roleBadge(user.role)}</td>
                    <td>
                      {user.status === 'ACTIVE' ? (
                        <span className="badge badge-success">ใช้งานได้</span>
                      ) : (
                        <span className="badge badge-danger">ระงับอยู่</span>
                      )}
                    </td>
                    <td className="text-sm text-gray-500">{formatDateTime(user.last_login_at)}</td>
                    <td className="text-sm text-gray-500">
                      {formatDateTime(user.password_changed_at)}
                      {user.must_change_password ? (
                        <span className="ml-2 badge badge-warning">ต้องเปลี่ยนรหัส</span>
                      ) : (
                        (() => {
                          const left = daysLeft(user.password_changed_at, maxAgeDays)
                          if (left === null) return null
                          return left <= 0 ? (
                            <span className="ml-2 badge badge-danger">หมดอายุแล้ว</span>
                          ) : (
                            <span className="ml-2 text-xs text-gray-400">เหลือ {left} วัน</span>
                          )
                        })()
                      )}
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <button onClick={() => openEdit(user)} disabled={busyId === user.id} title="แก้ไขข้อมูล" className="p-2 rounded-lg text-gray-400 hover:text-ev7-600 hover:bg-gray-100 transition-colors disabled:opacity-40">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleResetPassword(user)} disabled={busyId === user.id} title="รีเซ็ตรหัสผ่าน" className="p-2 rounded-lg text-gray-400 hover:text-amber-600 hover:bg-gray-100 transition-colors disabled:opacity-40">
                          <KeyRound className="w-4 h-4" />
                        </button>
                        <button onClick={() => toggleStatus(user)} disabled={busyId === user.id} title={user.status === 'ACTIVE' ? 'ระงับการใช้งาน' : 'คืนสิทธิ์'} className="p-2 rounded-lg text-gray-400 hover:text-amber-600 hover:bg-gray-100 transition-colors disabled:opacity-40">
                          {user.status === 'ACTIVE' ? <Ban className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                        </button>
                        <button onClick={() => handleDelete(user)} disabled={busyId === user.id} title="ลบผู้ใช้" className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-gray-100 transition-colors disabled:opacity-40">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination component */}
        {!loading && users.length > 0 && totalPages > 1 && (
          <div className="flex items-center justify-between mt-6">
            <div className="text-sm text-gray-500">
              แสดงหน้า {page} จากทั้งหมด {totalPages} หน้า
            </div>
            <div className="flex gap-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                ก่อนหน้า
              </button>
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => {
                  if (p === 1 || p === totalPages || (p >= page - 1 && p <= page + 1)) {
                    return (
                      <button key={p} onClick={() => setPage(p)} className={`w-10 h-10 rounded-lg text-sm font-medium transition-colors ${page === p ? 'bg-ev7-500 text-white' : 'hover:bg-gray-50 text-gray-700'}`}>
                        {p}
                      </button>
                    );
                  }
                  if (p === 2 && page > 3) return <span key={p} className="text-gray-400">...</span>;
                  if (p === totalPages - 1 && page < totalPages - 2) return <span key={p} className="text-gray-400">...</span>;
                  return null;
                })}
              </div>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal-content max-w-lg" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-6">เพิ่มผู้ใช้</h2>
            {formError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4 text-red-700 text-sm">{formError}</div>
            )}
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">ชื่อผู้ใช้ *</label>
                <input
                  type="text"
                  value={createForm.username}
                  onChange={(e) => setCreateForm({ ...createForm, username: e.target.value.toLowerCase() })}
                  className="input-field font-mono"
                  placeholder="เช่น somchai.j"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">ใช้ได้เฉพาะ a-z 0-9 . _ - และแก้ไขภายหลังไม่ได้</p>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">ชื่อ-นามสกุล *</label>
                <input
                  type="text"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="input-field"
                  placeholder="เช่น สมชาย ใจดี"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">สิทธิ์</label>
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as 'ADMIN' | 'SUPER_ADMIN' })}
                  className="input-field"
                >
                  <option value="ADMIN">ADMIN — ใช้งานระบบได้ แต่จัดการผู้ใช้ไม่ได้</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN — จัดการผู้ใช้ได้ด้วย</option>
                </select>
              </div>
              <p className="text-xs text-gray-500">
                ระบบจะสุ่มรหัสผ่านให้อัตโนมัติและแสดงเพียงครั้งเดียวหลังกดบันทึก
              </p>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary flex-1 py-3">ยกเลิก</button>
                <button type="submit" disabled={creating} className="btn-primary flex-1 py-3">
                  {creating ? 'กำลังสร้าง...' : 'สร้างผู้ใช้'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="modal-overlay" onClick={() => setEditing(null)}>
          <div className="modal-content max-w-lg" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-1">แก้ไขข้อมูลผู้ใช้</h2>
            <p className="text-sm text-gray-500 font-mono mb-6">{editing.username}</p>
            {formError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4 text-red-700 text-sm">{formError}</div>
            )}
            <form onSubmit={handleEdit} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">ชื่อ-นามสกุล *</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="input-field"
                  placeholder="เช่น สมชาย ใจดี"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">สิทธิ์</label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as 'ADMIN' | 'SUPER_ADMIN' })}
                  className="input-field"
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="btn-secondary flex-1 py-3">ยกเลิก</button>
                <button type="submit" disabled={saving} className="btn-primary flex-1 py-3">
                  {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* นโยบายรหัสผ่าน */}
      {showPolicy && (
        <div className="modal-overlay" onClick={() => setShowPolicy(false)}>
          <div className="modal-content max-w-lg" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-2">นโยบายรหัสผ่าน</h2>
            <p className="text-sm text-gray-500 mb-6">
              มีผลกับบัญชีผู้ดูแลระบบทุกคน เมื่อรหัสหมดอายุ ระบบจะบังคับให้เปลี่ยนตอนเข้าสู่ระบบครั้งถัดไป
            </p>
            <form onSubmit={savePolicy} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  บังคับเปลี่ยนรหัสผ่านทุกกี่วัน
                </label>
                <input
                  type="number"
                  min={0}
                  max={3650}
                  value={policyDraft}
                  onChange={(e) => setPolicyDraft(e.target.value)}
                  className="input-field w-40"
                  placeholder="90"
                />
                <p className="text-xs text-gray-500 mt-2">
                  ใส่ 0 หากไม่ต้องการบังคับเปลี่ยนตามรอบ ซึ่งเป็นแนวทางที่ NIST ปัจจุบันแนะนำ
                  ส่วน 90 วันเป็นค่าที่ใช้กันทั่วไปสำหรับการตรวจสอบที่ยังยึดเกณฑ์เดิม
                </p>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowPolicy(false)} className="btn-secondary flex-1 py-3">ยกเลิก</button>
                <button type="submit" disabled={savingPolicy} className="btn-primary flex-1 py-3">
                  {savingPolicy ? 'กำลังบันทึก...' : 'บันทึก'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ประวัติการกระทำกับบัญชีแอดมิน */}
      {showAudit && (
        <div className="modal-overlay" onClick={() => setShowAudit(false)}>
          <div className="modal-content max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-2">ประวัติการใช้งาน</h2>
            <p className="text-sm text-gray-500 mb-4">30 รายการล่าสุด</p>
            {loadingLogs ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin w-8 h-8 border-4 border-ev7-500 border-t-transparent rounded-full" />
              </div>
            ) : logs.length === 0 ? (
              <p className="text-center text-gray-500 py-8">ยังไม่มีประวัติ</p>
            ) : (
              <div className="table-container table-nowrap">
                <table>
                  <thead>
                    <tr>
                      <th>เวลา</th>
                      <th>ผู้ทำ</th>
                      <th>การกระทำ</th>
                      <th>บัญชีที่ถูกกระทำ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="text-sm text-gray-500">{formatDateTime(log.created_at)}</td>
                        <td className="font-mono text-sm">{log.actor_username}</td>
                        <td className="text-sm font-medium">{ACTION_LABEL[log.action] || log.action}</td>
                        <td className="font-mono text-sm text-gray-500">{log.target_username || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <button onClick={() => setShowAudit(false)} className="btn-secondary w-full py-3 mt-4">ปิด</button>
          </div>
        </div>
      )}

      {/* รหัสผ่านที่สุ่มได้ — แสดงครั้งเดียว */}
      {newPassword && (
        <div className="modal-overlay" onClick={() => setNewPassword(null)}>
          <div className="modal-content max-w-lg" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-2">รหัสผ่านสำหรับ {newPassword.username}</h2>
            <p className="text-sm text-gray-500 mb-4">
              รหัสนี้แสดงเพียงครั้งเดียว ปิดหน้าต่างนี้แล้วจะดูซ้ำไม่ได้ ต้องรีเซ็ตใหม่เท่านั้น
            </p>
            <div className="flex gap-2">
              <code className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 font-mono text-lg tracking-wide break-all">
                {newPassword.password}
              </code>
              <button onClick={copyPassword} className="btn-secondary px-4" title="คัดลอก">
                {copied ? <Check className="w-5 h-5 text-ev7-600" /> : <Copy className="w-5 h-5" />}
              </button>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mt-4 text-amber-800 text-sm">
              ส่งรหัสนี้ให้เจ้าของบัญชีทางช่องทางที่ปลอดภัย เจ้าตัวจะถูกบังคับให้เปลี่ยนรหัสเองเมื่อเข้าสู่ระบบครั้งแรก
            </div>
            <button onClick={() => setNewPassword(null)} className="btn-primary w-full py-3 mt-4">
              บันทึกรหัสไว้แล้ว ปิดหน้าต่าง
            </button>
          </div>
        </div>
      )}
    </>
  )
}
