import NextAuth from 'next-auth'

// Edge-compatible auth config (no DB queries, just JWT verification)
export const { auth: authMiddleware } = NextAuth({
  providers: [], // No providers needed for middleware JWT check
  callbacks: {
    async jwt({ token }) {
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        ;(session.user as { role: string }).role = token.role as string
        // ต้องส่งต่อด้วย ไม่งั้น proxy แยกไม่ออกว่าใครเป็น SUPER_ADMIN
        session.user.admin_role = (token.admin_role as 'SUPER_ADMIN' | 'ADMIN' | null) ?? null
        session.user.must_change_password = (token.must_change_password as boolean) ?? false
      }
      return session
    },
  },
  session: { strategy: 'jwt' },
  secret: process.env.AUTH_SECRET,
})
