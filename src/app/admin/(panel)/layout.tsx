'use client'

import { useSession, signOut } from 'next-auth/react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Car, LayoutDashboard, Users, ClipboardCheck, Award, LogOut, Menu, X, ChevronRight, BookOpen, ShieldCheck, UserCircle } from 'lucide-react'
import { useState } from 'react'

/**
 * เมนูแบ่งเป็นหมวด — หมวดที่ตั้ง superAdminOnly จะซ่อนจาก ADMIN ธรรมดา
 * (proxy.ts กั้นเส้นทางไว้อีกชั้น การซ่อนเมนูอย่างเดียวไม่ใช่การกันสิทธิ์)
 */
const navGroups = [
  {
    label: 'จัดการระบบอบรม',
    superAdminOnly: false,
    items: [
      { href: '/admin', icon: LayoutDashboard, label: 'แดชบอร์ด' },
      { href: '/admin/courses', icon: BookOpen, label: 'จัดการหลักสูตร' },
      { href: '/admin/drivers', icon: Users, label: 'จัดการคนขับ' },
      { href: '/admin/quiz', icon: ClipboardCheck, label: 'จัดการข้อสอบ' },
      { href: '/admin/certificates', icon: Award, label: 'จัดการ Certificate' },
    ],
  },
  {
    label: 'ผู้ดูแลระบบ',
    superAdminOnly: true,
    items: [{ href: '/admin/users', icon: ShieldCheck, label: 'จัดการผู้ใช้' }],
  },
  {
    label: 'บัญชี',
    superAdminOnly: false,
    items: [{ href: '/admin/profile', icon: UserCircle, label: 'โปรไฟล์' }],
  },
]

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession()
  const pathname = usePathname()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const isSuperAdmin =
    (session?.user as { admin_role?: string } | undefined)?.admin_role === 'SUPER_ADMIN'
  const visibleGroups = navGroups.filter((group) => !group.superAdminOnly || isSuperAdmin)

  // Don't show layout on login page
  if (pathname === '/admin/login') {
    return <>{children}</>
  }

  const isActive = (href: string) => {
    if (href === '/admin') return pathname === '/admin'
    return pathname.startsWith(href)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile Header */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-lg border-b border-gray-100 lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg gradient-bg flex items-center justify-center">
              <Car className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-bold text-gray-900">EV7 Admin</span>
          </div>
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 rounded-lg hover:bg-gray-100">
            {sidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {sidebarOpen && (
          <div className="absolute top-full left-0 right-0 bg-white border-b border-gray-200 shadow-lg z-50">
            <nav className="p-4 space-y-1">
              {visibleGroups.map((group) => (
                <div key={group.label} className="pt-2 first:pt-0">
                  <div className="px-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    {group.label}
                  </div>
                  {group.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                        isActive(item.href) ? 'bg-ev7-50 text-ev7-700' : 'text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <item.icon className="w-5 h-5" />
                      {item.label}
                    </Link>
                  ))}
                </div>
              ))}
              <button
                onClick={() => signOut({ redirectTo: '/admin/login' })}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 w-full"
              >
                <LogOut className="w-5 h-5" />
                ออกจากระบบ
              </button>
            </nav>
          </div>
        )}
      </header>

      <div className="flex">
        {/* Desktop Sidebar */}
        {/*
          h-screen + sticky + self-start = แถบเมนูสูงเท่าจอพอดีและตรึงอยู่กับที่
          ของเดิมใช้ min-h-screen ซึ่งทำให้ aside ยืดสูงเท่าเนื้อหาทั้งหน้า
          sticky จึงไม่มีผล เพราะ element สูงกว่าจอจะเลื่อนตามไปจนกว่าจะพ้นก้น
          overflow-y-auto กันกรณีจอเตี้ยจนเมนูล้น ให้เลื่อนในแถบเองแทนที่จะโดนตัด
        */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:h-screen lg:sticky lg:top-0 lg:self-start lg:overflow-y-auto bg-white border-r border-gray-100 p-6">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl gradient-bg flex items-center justify-center">
              <Car className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="text-lg font-bold text-gray-900">EV7 Learning</div>
              <div className="text-xs text-gray-400">Admin Panel</div>
            </div>
          </div>

          <nav className="flex-1 space-y-4">
            {visibleGroups.map((group) => (
              <div key={group.label} className="space-y-1">
                <div className="px-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  {group.label}
                </div>
                {group.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                      isActive(item.href)
                        ? 'bg-ev7-50 text-ev7-700 shadow-sm'
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    }`}
                  >
                    <item.icon className="w-5 h-5" />
                    {item.label}
                  </Link>
                ))}
              </div>
            ))}
          </nav>

          <div className="border-t border-gray-100 pt-4 mt-4">
            <div className="flex items-center gap-3 px-4 py-2 mb-2">
              <div className="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center text-white text-sm font-bold">
                {session?.user?.name?.charAt(0) || 'A'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-gray-900 truncate">{session?.user?.name}</div>
                <div className="text-xs text-gray-400">ผู้ดูแลระบบ</div>
              </div>
            </div>
            <button
              onClick={() => signOut({ redirectTo: '/admin/login' })}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 w-full transition-colors"
            >
              <LogOut className="w-5 h-5" />
              ออกจากระบบ
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 min-h-screen">
          <div className="p-4 lg:p-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
