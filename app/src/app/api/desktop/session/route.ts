// Desktop edition only: opens the books for the person at this computer.
//
// The Mac app has no sign-in screen. The proxy only lets the app's own window reach the
// server (it checks a secret the app creates on every launch), so a request that gets
// here comes from that window. This route gives it the owner's session.
//
// On a server install this route does not exist: it answers 404.
import { encode } from 'next-auth/jwt'
import prisma from '@/lib/prisma'
import { IS_DESKTOP } from '@/lib/desktop'

export const dynamic = 'force-dynamic'

const SESSION_COOKIE = 'authjs.session-token'
const MAX_AGE = 60 * 60 * 24 * 30

const go = (to: string, cookie?: string) =>
  new Response(null, {
    status: 307,
    headers: { Location: to, 'Cache-Control': 'no-store', ...(cookie ? { 'Set-Cookie': cookie } : {}) },
  })

export async function GET() {
  if (!IS_DESKTOP) return new Response('Not found', { status: 404 })

  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!secret) return new Response('Not configured', { status: 500 })

  const owner = await prisma.user.findFirst({ where: { role: 'owner' } })
  if (!owner) return go('/setup')

  const token = await encode({
    token: { sub: owner.id, id: owner.id, role: 'owner', name: owner.name, email: owner.email },
    secret,
    salt: SESSION_COOKIE,
    maxAge: MAX_AGE,
  })
  return go('/dashboard', `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}`)
}
