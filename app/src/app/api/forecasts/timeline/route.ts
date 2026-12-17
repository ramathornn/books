import { NextRequest } from 'next/server'
import prisma from '@/lib/prisma'
import { readAuth } from '@/lib/forecasts/api'
import { loadScenario } from '@/lib/forecasts/server'
import { balanceAt, buildEvents, computeBase, pickAnchor } from '@/lib/forecasts/dailyBalance'
import { hasAssignedDay } from '@/lib/forecasts/flowDays'
import { FALLBACK_RATES } from '@/lib/forecasts/currency'
import { getCadRate } from '@/lib/fx'
import type { Rates } from '@/lib/forecasts/types'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// The Cash Flow page as data: every scenario on one set of dates, with the
// balance per day and each income or expense line on the day it lands.
//   ?from=YYYY-MM-DD (default 7 days ago)   ?days=N (window length, default 30, max 366)
// The "next 30 days" figures are always measured from today, whatever the window.
export async function GET(request: NextRequest) {
  const denied = await readAuth(request)
  if (denied) return denied

  const sp = request.nextUrl.searchParams
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sp.get('from') ?? '')
  const from = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7)
  const days = Math.min(366, Math.max(1, parseInt(sp.get('days') ?? '30', 10) || 30))
  const endOfDay = (base: Date, plus: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + plus, 23, 59, 59, 999)

  const baseRates: Rates = { ...FALLBACK_RATES }
  await Promise.all(['USD', 'EUR'].map(async (ccy) => { try { baseRates[ccy] = (await getCadRate(ccy, now)).rate } catch { /* fallback */ } }))

  const list = await prisma.forecastScenario.findMany({ orderBy: { sortOrder: 'asc' }, select: { id: true, kind: true } })
  list.sort((a, b) => (a.kind === 'business' ? 0 : 1) - (b.kind === 'business' ? 0 : 1))
  const scenarios = []
  for (const s of list) {
    const data = await loadScenario(s.id)
    if (!data) continue
    const rates: Rates = { ...baseRates }
    for (const [ccy, v] of Object.entries(data.rateOverrides)) rates[ccy] = v
    const events = buildEvents(data, rates)
    const anchor = pickAnchor(data)
    const base = computeBase(events, anchor)

    const daily: { date: string; balance: number }[] = []
    for (let i = 0; i <= days; i++) daily.push({ date: iso(endOfDay(from, i)), balance: Math.round(balanceAt(base, events, endOfDay(from, i))) })
    let low = { date: iso(today), balance: Math.round(balanceAt(base, events, endOfDay(today, 0))) }
    for (let i = 1; i <= 30; i++) {
      const balance = Math.round(balanceAt(base, events, endOfDay(today, i)))
      if (balance < low.balance) low = { date: iso(endOfDay(today, i)), balance }
    }

    const first = from.getTime(), last = endOfDay(from, days).getTime()
    const lines = events.filter((e) => e.t >= first && e.t <= last && e.section !== 'receivables').map((e) => {
      const section = e.section as 'income' | 'expenses'
      const rowId = data.ids.rows[section]?.[e.label] ?? null
      const booksOwned = !!data.linked?.[section]?.[e.label] && (data.linkedOverride?.[section]?.[e.label]?.[e.monthIdx] ?? true)
      return {
        date: iso(e.date),
        section,
        row: e.label,
        rowId,
        monthIndex: e.monthIdx,
        month: data.months[e.monthIdx] ?? null,
        day: e.day,
        amount: Math.round(e.amount * 100) / 100,
        // Only a line the user owns in that month can be given a different day.
        movable: !!rowId && !booksOwned,
        // false = nobody has placed it, so it sits on the default (last day of the month).
        dayWasSet: rowId ? hasAssignedDay(data.flowDays, section, e.label, e.monthIdx) : true,
      }
    })

    const anchorTyped = anchor ? data.bankBalances[String(anchor.monthIdx)] !== undefined : false
    scenarios.push({
      id: data.id,
      name: data.name,
      kind: data.kind,
      booksLinked: data.booksLinked,
      months: data.months,
      balanceToday: Math.round(balanceAt(base, events, endOfDay(today, 0))),
      balanceSource: anchor ? { type: anchorTyped ? 'entered' : 'books-banking', date: iso(anchor.date), monthIndex: anchor.monthIdx, amount: anchor.amount } : null,
      lowNext30Days: low,
      balanceIn30Days: Math.round(balanceAt(base, events, endOfDay(today, 30))),
      daily,
      lines,
    })
  }

  return Response.json({
    today: iso(today),
    from: iso(from),
    to: iso(endOfDay(from, days)),
    scenarios,
    notes: [
      'Amounts are CAD. Income lines are positive, expense lines negative. Balances are end of day.',
      'balanceSource is the most recent recorded balance the line is anchored on: "entered" = typed by the user or an agent, "books-banking" = read from Books bank accounts today. null = no balance recorded, so balances start from zero.',
      'To move a line: PUT /api/forecasts/{id}/flow-days {rowId, monthIndex, day, scope:"month"} (this month only) or scope:"onward" (this month and later). scope:"clear" puts it back on the default day. A line stays inside its own month.',
      'To set what is in the bank today: PUT /api/forecasts/{id}/bank-balances {monthIndex, day, amount} using today\'s month index and day; amount:null removes it.',
      'To change an amount: PUT /api/forecasts/{id}/cells {cells:[{rowId, monthIndex, value}]}.',
    ],
  })
}
