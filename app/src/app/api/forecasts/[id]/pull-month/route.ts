import { NextRequest } from 'next/server'
import { z } from 'zod'
import { writeAuth, notFound, parseBody } from '@/lib/forecasts/api'
import { pullBooksMonth } from '@/lib/forecasts/detach'

type Ctx = { params: Promise<{ id: string }> }

const schema = z.object({ monthIndex: z.number().int().min(0).max(239) })

// Overwrite one month of the forecast with what Books has for it.
export async function POST(request: NextRequest, { params }: Ctx) {
  const denied = await writeAuth(request)
  if (denied) return denied
  const { id } = await params
  const parsed = await parseBody(request, schema)
  if ('error' in parsed) return parsed.error
  const rows = await pullBooksMonth(id, parsed.data.monthIndex)
  if (rows === null) return notFound('Scenario or month')
  return Response.json({ ok: true, rows })
}
