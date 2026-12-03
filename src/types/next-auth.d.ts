import { DefaultSession } from 'next-auth'

type AdminRoleValue = 'SUPER_ADMIN' | 'ADMIN' | null

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      role: string
      admin_role?: AdminRoleValue
      must_change_password?: boolean
    } & DefaultSession['user']
  }

  interface User {
    role: string
    admin_role?: AdminRoleValue
    must_change_password?: boolean
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    role: string
    id: string
    admin_role?: AdminRoleValue
    must_change_password?: boolean
  }
}
