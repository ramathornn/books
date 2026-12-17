import { NextRequest } from 'next/server'
import { writeAuth, notFound } from '@/lib/forecasts/api'
import { detachFromBooks } from '@/lib/forecasts/detach'

type Ctx = { params: Promise<{ id: string }> }

// Copy every Books-derived number into ordinary editable rows and turn the link off.
export async function POST(request: NextRequest, { params }: Ctx) {
  const denied = await writeAuth(request)
  if (denied) return denied
  const { id } = await params
  const rows = await detachFromBooks(id)
  if (rows === null) return notFound()
  return Response.json({ ok: true, rows })
}
