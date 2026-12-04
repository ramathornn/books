// First-run setup.
//
// On a server install this endpoint stays closed: the owner account is created by the
// setup script, so nobody can claim a fresh install over the network.
//
// In the desktop edition there is no script to run and no sign-in screen, so the app asks
// for the company name and the owner's name on first launch. It works exactly once: as
// soon as any user exists it is closed again.
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import prisma from '@/lib/prisma'
import { IS_DESKTOP } from '@/lib/desktop'
import { seedDefaultBooks } from '@/lib/firstRun'

const CLOSED = { error: 'Setup is disabled. Admin accounts are managed by the system administrator.' }

// The desktop owner never signs in with these. They only fill the columns the user table needs.
const DESKTOP_OWNER_EMAIL = 'owner@books.local'

async function setupOpen(): Promise<boolean> {
  if (!IS_DESKTOP) return false
  return (await prisma.user.count()) === 0
}

export async function GET() {
  if (!(await setupOpen())) return Response.json({ error: 'Setup is disabled.' }, { status: 403 })
  return Response.json({ open: true })
}

function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean)
  const picked = words.length >= 2 ? words[0][0] + words[1][0] : (words[0] || 'B').slice(0, 2)
  return picked.toUpperCase()
}

export async function POST(request: Request) {
  if (!(await setupOpen())) return Response.json(CLOSED, { status: 403 })

  // Same-origin only: the form posts from the app window, nothing else should.
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (!origin || !host || new URL(origin).host !== host) {
    return Response.json({ error: 'Bad origin' }, { status: 403 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const companyName = String(body?.companyName ?? '').trim()
  const legalName = String(body?.legalName ?? '').trim() || companyName
  const name = String(body?.name ?? '').trim()

  if (!companyName || companyName.length > 120) return Response.json({ error: 'Enter your company name.' }, { status: 400 })
  if (!name || name.length > 120) return Response.json({ error: 'Enter your name.' }, { status: 400 })

  // A long random password nobody knows: there is no sign-in screen to type it into.
  const hashedPassword = await bcrypt.hash(randomBytes(32).toString('hex'), 12)

  try {
    await prisma.$transaction(async (tx) => {
      // Re-check inside the transaction so two quick submissions cannot both win.
      if ((await tx.user.count()) > 0) throw new Error('CLOSED')
      await tx.companySettings.upsert({
        where: { id: 'singleton' },
        update: { name: companyName, legalName, logoInitials: initials(companyName) },
        create: { id: 'singleton', name: companyName, legalName, logoInitials: initials(companyName) },
      })
      await tx.user.create({ data: { name, email: DESKTOP_OWNER_EMAIL, hashedPassword, role: 'owner' } })
    })
  } catch (e) {
    if (e instanceof Error && e.message === 'CLOSED') return Response.json(CLOSED, { status: 403 })
    throw e
  }

  await seedDefaultBooks()
  return Response.json({ ok: true })
}
