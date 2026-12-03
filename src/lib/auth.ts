import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import { prisma } from '@/lib/prisma'
import bcrypt from 'bcryptjs'
import { getSecurityConfig, isPasswordExpired } from '@/lib/admin-policy'

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      id: 'driver-login',
      name: 'Driver Login',
      credentials: {
        national_id: { label: 'National ID', type: 'text' },
        date_of_birth: { label: 'Date of Birth', type: 'text' },
      },
      async authorize(credentials) {
        const nationalId = credentials?.national_id as string
        const dob = credentials?.date_of_birth as string

        if (!nationalId) return null

        const driver = await prisma.driver.findUnique({
          where: { national_id: nationalId },
        })

        if (!driver) return null
        if (driver.status === 'INACTIVE') return null

        if (!dob) return null
        const driverDob = driver.date_of_birth.toISOString().split('T')[0]
        if (driverDob !== dob) return null

        return {
          id: driver.id,
          name: driver.full_name,
          email: driver.national_id,
          role: 'driver',
        }
      },
    }),
    Credentials({
      id: 'admin-login',
      name: 'Admin Login',
      credentials: {
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        try {
          const username = credentials?.username as string
          const password = credentials?.password as string

          if (!username || !password) return null

          const admin = await prisma.admin.findUnique({
            where: { username },
          })

          if (!admin) return null

          if (admin.deleted_at || admin.status !== 'ACTIVE') return null

          const isValid = await bcrypt.compare(password, admin.password_hash)
          if (!isValid) return null

          try {
            await prisma.admin.update({
              where: { id: admin.id },
              data: { last_login_at: new Date() },
            })
          } catch (err) {
            console.error('[AUTH] บันทึก last_login_at ไม่สำเร็จ:', err)
          }

          let mustChange = admin.must_change_password
          if (!mustChange) {
            try {
              const config = await getSecurityConfig()
              mustChange = isPasswordExpired(admin.password_changed_at, config.password_max_age_days)
            } catch (err) {
              console.error('[AUTH] อ่านค่านโยบายรหัสผ่านไม่สำเร็จ:', err)
            }
          }

          return {
            id: admin.id,
            name: admin.name,
            email: admin.username,
            role: 'admin',
            admin_role: admin.role,
            must_change_password: mustChange,
          }
        } catch (err) {
          console.error('[AUTH] Admin login error:', err)
          return null
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.role = (user as { role: string }).role
        token.id = user.id
        token.admin_role = (user as { admin_role?: 'SUPER_ADMIN' | 'ADMIN' }).admin_role ?? null
        token.must_change_password =
          (user as { must_change_password?: boolean }).must_change_password ?? false
      }

      if (trigger === 'update') {
        token.must_change_password = false
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        ;(session.user as { role: string }).role = token.role as string
        session.user.admin_role = (token.admin_role as 'SUPER_ADMIN' | 'ADMIN' | null) ?? null
        session.user.must_change_password = (token.must_change_password as boolean) ?? false
      }
      return session
    },
  },
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
  },
  logger: {
    error(error) {
      const err = error as { name?: string; type?: string; code?: string } | undefined
      if (
        err?.type === 'CredentialsSignin' ||
        err?.code === 'credentials' ||
        err?.name === 'CredentialsSignin'
      ) {
        console.warn('[AUTH] เข้าสู่ระบบไม่สำเร็จ: ข้อมูลยืนยันตัวตนไม่ถูกต้อง')
        return
      }
      console.error('[AUTH]', error)
    },
    warn(code) {
      console.warn('[AUTH]', code)
    },
    debug() {
    },
  },
})
