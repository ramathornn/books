'use client'

// Cash flow as a timeline: start from the balance you have today, walk back to
// see where things were and forward to see where they are going. Business and
// personal share one set of dates, and every income or expense line is a pill
// on the day it moves money. Lines and amounts come from the Income and
// Expenses pages; this page only places them in time.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useForecast } from '@/components/forecasts/ForecastProvider'
import { Card, Hero, MetricGrid } from '@/components/forecasts/ui'
import { fmtMoney } from '@/lib/forecasts/computed'
import { balanceAt, buildEvents, computeBase, pickAnchor } from '@/lib/forecasts/dailyBalance'
import { setFlowDay as withFlowDay } from '@/lib/forecasts/flowDays'
import { MONTH_NAMES, daysInMonth, monthLabel, parseMonthLabel } from '@/lib/forecasts/months'
import type { ForecastData, Rates } from '@/lib/forecasts/types'
import { toast } from '@/lib/toast'

type RowSection = 'income' | 'expenses'
/** One line's payment day in one month. */
interface Move { section: RowSection; row: string; monthIdx: number }
interface Drag extends Move { side: string; key: string; from: number; day: number }
interface Chip { key: string; off: number; amount: number; text: string; width: number; move: Move | null }
interface Placed extends Chip { x: number; y: number; anchorY: number }
interface Lane { id: string; name: string; kind: ForecastData['kind']; today: number; start: number; points: number[]; low: { off: number; bal: number }; end: number; chips: Chip[] }
/** One scenario on the page and how to save changes to it. */
interface Side {
  data: ForecastData
  setBalance: (monthIdx: number, amount: number, day: number) => void
  clearBalance: (monthIdx: number) => void
  moveDay: (m: Move, day: number) => void
}

const SPAN = 30 // days on screen
const W = 1100, L = 78, R = 84, PLOT_W = W - L - R, PLOT_H = 240, PLOT_PAD = 16, CHIP_H = 20, CHIP_GAP = 3
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const signed = (n: number) => `${n < 0 ? '−' : '+'}${fmtMoney(Math.abs(n))}`
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** Day arithmetic relative to today (offset 0). */
function calendar(today: Date) {
  const dateAt = (off: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + off)
  const endOf = (off: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + off, 23, 59, 59, 999)
  const offsetOf = (d: Date) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - today.getTime()) / 86400000)
  const label = (off: number) => (off === 0 ? 'today' : `${MONTH_NAMES[dateAt(off).getMonth()]} ${dateAt(off).getDate()}`)
  return { dateAt, endOf, offsetOf, label }
}

/** End-of-day balances across a window, from the scenario's own lines and its latest recorded balance. */
function buildLane(data: ForecastData, rates: Rates, today: Date, start: number, span: number, drag: Drag | null, margin = 0): Lane {
  const cal = calendar(today)
  // While a pill is being dragged, show the result of dropping it where it is.
  const d = drag && drag.side === data.id ? { ...data, flowDays: withFlowDay(data.flowDays, drag.section, drag.row, drag.monthIdx, drag.day, 'month') } : data
  const events = buildEvents(d, rates)
  const base = computeBase(events, pickAnchor(d))
  const end = start + span
  const points: number[] = []
  for (let off = start; off <= end; off++) points.push(balanceAt(base, events, cal.endOf(off)))
  // The low that matters is the one still ahead; in a window that is all past, the low of that window.
  // `margin` days at each end are spare, kept off screen for pulling into view, so the low is not looked for there.
  const seenFrom = start + margin, seenTo = end - margin
  const from = seenTo < 0 ? seenFrom : Math.max(seenFrom, 0)
  let low = { off: from, bal: points[from - start] }
  for (let off = from; off <= seenTo; off++) if (points[off - start] < low.bal) low = { off, bal: points[off - start] }

  const first = cal.dateAt(start).getTime(), last = cal.endOf(end).getTime()
  const chips: Chip[] = []
  events.forEach((e, i) => {
    if (e.t < first || e.t > last || e.section === 'receivables') return
    const section: RowSection = e.section
    // Only a line the user owns in that month can be moved; Books-dated events stay where Books put them.
    const ownRow = d.ids.rows[section]?.[e.label] !== undefined
    const booksOwned = !!d.linked?.[section]?.[e.label] && (d.linkedOverride?.[section]?.[e.label]?.[e.monthIdx] ?? true)
    const move = ownRow && !booksOwned ? { section, row: e.label, monthIdx: e.monthIdx } : null
    const name = e.label.length > 24 ? `${e.label.slice(0, 23)}…` : e.label
    const text = `${name} ${signed(e.amount)}`
    chips.push({ key: move ? `${section}|${e.label}|${e.monthIdx}` : `books|${i}`, off: cal.offsetOf(e.date), amount: e.amount, text, width: text.length * 6.3 + 16, move })
  })
  return { id: data.id, name: data.name, kind: data.kind, today: balanceAt(base, events, cal.endOf(0)), start, points, low, end: points[points.length - 1], chips }
}

/** Round axis values for a balance range: about four evenly spaced dollar amounts. */
function axis(min: number, max: number): number[] {
  const raw = (max - min || Math.abs(max) || 1000) / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= raw)!
  const ticks: number[] = []
  for (let v = Math.floor(min / step) * step; v < max + step; v += step) ticks.push(Math.round(v))
  return ticks
}

/**
 * Put each pill on the line at the day it moves the balance. When two would
 * overlap (same day, or neighbours), the later one slides up or down to the nearest free spot.
 */
function placeOnLine(chips: Chip[], X: (off: number) => number, lineY: (c: Chip) => number, top: number, reserved: { x: number; y: number; w: number; h: number }[]): Placed[] {
  const taken = [...reserved]
  const free = (x: number, y: number, w: number) => !taken.some((t) => x < t.x + t.w + 4 && x + w + 4 > t.x && y < t.y + t.h + CHIP_GAP && y + CHIP_H + CHIP_GAP > t.y)
  const out: Placed[] = []
  for (const c of chips) {
    const x = X(c.off) - c.width / 2
    const want = lineY(c) - CHIP_H / 2
    let y = clamp(want, top, top + PLOT_H - CHIP_H)
    for (let k = 0; k < 24; k++) {
      // Try the line itself, then alternate a row above, a row below, two above…
      const tryY = want + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * (CHIP_H + CHIP_GAP)
      if (tryY < top || tryY > top + PLOT_H - CHIP_H) continue
      if (free(x, tryY, c.width)) { y = tryY; break }
    }
    taken.push({ x, y, w: c.width, h: CHIP_H })
    out.push({ ...c, x, y, anchorY: want + CHIP_H / 2 })
  }
  return out
}

const LINE: Record<ForecastData['kind'], string> = { business: 'var(--accent)', personal: 'var(--ok-solid)' }

function Timeline({ lanes, today, view, span, dragKey, dropAt, canDrag, onDragStart, onDragTo, onDragEnd, onPan }: {
  lanes: Lane[]; today: Date; view: number; span: number; dragKey: string | null; canDrag: boolean
  /** While a pill is held: the lane it belongs to and the day it would land on if dropped now. */
  dropAt: { laneId: string; off: number } | null
  onDragStart: (laneId: string, chip: Chip) => void; onDragTo: (off: number) => void; onDragEnd: () => void
  /** The chart was pulled: `view` is the new left edge in days from today; `settle` is true once it is let go. */
  onPan: (view: number, settle: boolean) => void
}) {
  const cal = calendar(today)
  const clip = useId()
  const grip = useRef<{ x: number; view: number; daysPerPx: number } | null>(null)
  const [held, setHeld] = useState(false)
  const X = (off: number) => L + ((off - view) / span) * PLOT_W
  const dayW = PLOT_W / span
  const tops: number[] = []
  let height = 22
  for (let i = 0; i < lanes.length; i++) { tops.push(height + 26); height += PLOT_H + 70 }
  // Lanes carry a day or two beyond each edge so there is something to pull into view.
  const first = lanes[0]?.start ?? Math.floor(view)
  const offs = Array.from({ length: lanes[0]?.points.length ?? 0 }, (_, i) => first + i)
  const even = (o: number) => ((o % 2) + 2) % 2 === 0
  const todayIn = offs.includes(0)

  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    grip.current = { x: e.clientX, view, daysPerPx: span / ((PLOT_W / W) * e.currentTarget.getBoundingClientRect().width) }
    setHeld(true)
  }
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragKey) {
      const r = e.currentTarget.getBoundingClientRect()
      const px = ((e.clientX - r.left) * W) / r.width
      onDragTo(Math.round(view + ((px - L) / PLOT_W) * span))
      return
    }
    const g = grip.current
    if (g) onPan(g.view - (e.clientX - g.x) * g.daysPerPx, false)
  }
  const up = () => {
    if (dragKey) onDragEnd()
    if (grip.current) { grip.current = null; setHeld(false); onPan(view, true) }
  }
  const keys = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 7 : 1
    if (e.key === 'ArrowLeft') onPan(Math.round(view) - step, true)
    if (e.key === 'ArrowRight') onPan(Math.round(view) + step, true)
  }
  return (
    <svg viewBox={`0 0 ${W} ${height}`} tabIndex={0} className="block w-full min-w-[860px] select-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent" style={{ touchAction: 'none', cursor: dragKey ? 'ew-resize' : held ? 'grabbing' : 'grab' }}
      role="img" aria-label={`Day-by-day balance from ${cal.label(Math.round(view))} to ${cal.label(Math.round(view) + span)}. Drag or use the arrow keys to move through time.`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { if (dragKey) onDragEnd() }} onKeyDown={keys}>
      <defs>
        <clipPath id={clip}><rect x={L} y={0} width={PLOT_W} height={height} /></clipPath>
        <linearGradient id={`${clip}-l`}><stop offset="0" style={{ stopColor: 'var(--surface)', stopOpacity: 1 }} /><stop offset="1" style={{ stopColor: 'var(--surface)', stopOpacity: 0 }} /></linearGradient>
        <linearGradient id={`${clip}-r`}><stop offset="0" style={{ stopColor: 'var(--surface)', stopOpacity: 0 }} /><stop offset="1" style={{ stopColor: 'var(--surface)', stopOpacity: 1 }} /></linearGradient>
      </defs>
      <g clipPath={`url(#${clip})`}>
        {offs.filter((o) => cal.dateAt(o).getDate() === 1).map((o) => <text key={o} x={X(o) + 4} y={12} fontSize={11} fontWeight={600} fill="var(--ink-2)">{MONTH_NAMES[cal.dateAt(o).getMonth()]} {cal.dateAt(o).getFullYear()}</text>)}
        {todayIn && <text x={X(0)} y={12} fontSize={11} fontWeight={600} textAnchor="middle" fill="var(--accent-text)">Today</text>}
      </g>
      {lanes.map((l, i) => {
        const top = tops[i]
        const ticks = axis(Math.min(...l.points), Math.max(...l.points))
        const lo = ticks[0], hi = ticks[ticks.length - 1]
        const Y = (b: number) => top + PLOT_PAD + (1 - (b - lo) / (hi - lo || 1)) * (PLOT_H - PLOT_PAD * 2)
        const lastOff = l.start + l.points.length - 1
        const at = (off: number) => l.points[clamp(off - l.start, 0, l.points.length - 1)]
        const lowLabel = { x: X(l.low.off) + 8, y: Y(l.low.bal) + 6, w: 136, h: 16 }
        const placed = placeOnLine(l.chips, X, (c) => Y(at(c.off)), top, [lowLabel])
        // The account balance, one point per day.
        const d = l.points.map((b, k) => `${k ? 'L' : 'M'}${X(l.start + k)},${Y(b)}`).join(' ')
        const negative = l.low.bal < 0
        const edge = at(Math.round(view) + span)
        return (
          <g key={l.id}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={L + PLOT_W} y1={Y(t)} y2={Y(t)} stroke={t === 0 && lo < 0 ? 'var(--danger-solid)' : 'var(--line)'} strokeWidth={1} strokeDasharray={t === 0 && lo < 0 ? '4 3' : undefined} />
                <text x={L - 8} y={Y(t) + 4} fontSize={11} textAnchor="end" fill="var(--ink-2)" style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(t)}</text>
              </g>
            ))}
            <text x={L} y={top - 10} fontSize={13} fontWeight={600} fill="var(--ink)">{l.name}<tspan dx={10} fontSize={12} fontWeight={400} fill="var(--ink-2)">{fmtMoney(l.today)} today</tspan></text>
            <text x={L + PLOT_W + 8} y={Y(edge) + 4} fontSize={12} fontWeight={600} fill="var(--ink)" style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(edge)}</text>
            {/* Everything below moves with the dates when the chart is pulled. */}
            <g clipPath={`url(#${clip})`}>
              {l.start < 0 && <rect x={X(l.start)} y={top} width={X(Math.min(0, lastOff)) - X(l.start)} height={PLOT_H} fill="var(--surface-2)" opacity={0.6} />}
              {offs.map((o) => {
                const firstOfMonth = cal.dateAt(o).getDate() === 1
                if (!firstOfMonth && !even(o)) return null
                return <line key={o} x1={X(o)} x2={X(o)} y1={top} y2={top + PLOT_H} stroke={firstOfMonth ? 'var(--line-strong)' : 'var(--line)'} strokeWidth={1} />
              })}
              {offs.filter(even).map((o) => <text key={o} x={X(o)} y={top + PLOT_H + 14} fontSize={11} textAnchor="middle" fill="var(--ink-2)">{MONTH_NAMES[cal.dateAt(o).getMonth()]} {cal.dateAt(o).getDate()}</text>)}
              {todayIn && <line x1={X(0)} x2={X(0)} y1={top} y2={top + PLOT_H} stroke="var(--accent)" strokeWidth={1.5} />}
              {/* The day a held pill would land on: a lit column in every lane, so both balances can be read off it. */}
              {dropAt && <rect x={X(dropAt.off) - dayW / 2} y={top} width={dayW} height={PLOT_H} fill="var(--accent)" opacity={dropAt.laneId === l.id ? 0.16 : 0.07} />}
              <path d={`${d} L${X(lastOff)},${top + PLOT_H} L${X(l.start)},${top + PLOT_H} Z`} fill={LINE[l.kind]} opacity={0.07} />
              <path d={d} fill="none" stroke={LINE[l.kind]} strokeWidth={2.5} strokeLinejoin="round" />
              <circle cx={X(l.low.off)} cy={Y(l.low.bal)} r={4.5} fill={negative ? 'var(--danger-solid)' : 'var(--warn-solid)'} stroke="var(--surface)" strokeWidth={2} />
              <text x={lowLabel.x} y={lowLabel.y + 12} fontSize={11.5} fontWeight={600} fill={negative ? 'var(--danger)' : 'var(--warn)'} style={{ fontVariantNumeric: 'tabular-nums' }}>Low {fmtMoney(l.low.bal)}, {cal.label(l.low.off)}</text>
              {/* A pill pushed off the line keeps a thin tie back to it. */}
              {placed.filter((c) => Math.abs(c.y + CHIP_H / 2 - c.anchorY) > CHIP_H / 2).map((c) => <line key={c.key} x1={X(c.off)} x2={X(c.off)} y1={c.anchorY} y2={c.y + CHIP_H / 2} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />)}
              {placed.map((c) => {
                const inflow = c.amount > 0
                const active = dragKey === `${l.id}/${c.key}`
                const movable = canDrag && !!c.move
                return (
                  <g key={c.key} opacity={c.off <= 0 ? 0.6 : 1} style={{ cursor: movable ? 'ew-resize' : undefined }} onPointerDown={movable ? (e) => { e.preventDefault(); e.stopPropagation(); onDragStart(l.id, c) } : undefined}>
                    <rect x={c.x} y={c.y} width={c.width} height={CHIP_H} rx={10} fill={inflow ? 'var(--ok-soft)' : 'var(--surface-2)'} stroke={active ? 'var(--accent)' : inflow ? 'var(--ok-line)' : 'var(--line-strong)'} strokeWidth={active ? 2 : 1} />
                    <text x={c.x + c.width / 2} y={c.y + CHIP_H / 2 + 1} fontSize={11} fontWeight={500} textAnchor="middle" dominantBaseline="middle" fill={inflow ? 'var(--ok)' : 'var(--ink)'} style={{ fontVariantNumeric: 'tabular-nums' }}>{c.text}</text>
                  </g>
                )
              })}
              {dropAt && dropAt.laneId === l.id && (
                <g pointerEvents="none">
                  <line x1={X(dropAt.off)} x2={X(dropAt.off)} y1={top} y2={top + PLOT_H} stroke="var(--accent)" strokeWidth={1} strokeDasharray="3 3" />
                  <rect x={X(dropAt.off) - 44} y={top + PLOT_H + 2} width={88} height={18} rx={9} fill="var(--accent)" />
                  <text x={X(dropAt.off)} y={top + PLOT_H + 12} fontSize={11} fontWeight={600} textAnchor="middle" dominantBaseline="middle" fill="white">{WEEKDAY[cal.dateAt(dropAt.off).getDay()]}, {MONTH_NAMES[cal.dateAt(dropAt.off).getMonth()]} {cal.dateAt(dropAt.off).getDate()}</text>
                </g>
              )}
              {/* Dates and pills fade out at the edges instead of being cut off. */}
              <rect x={L} y={top - 2} width={26} height={PLOT_H + 22} fill={`url(#${clip}-l)`} pointerEvents="none" />
              <rect x={L + PLOT_W - 26} y={top - 2} width={26} height={PLOT_H + 22} fill={`url(#${clip}-r)`} pointerEvents="none" />
            </g>
          </g>
        )
      })}
    </svg>
  )
}

/** "What do you have right now?" for one scenario: type the balance, it becomes today's recorded balance. */
function BalanceBox({ side, balance, today, readOnly }: { side: Side; balance: number; today: Date; readOnly: boolean }) {
  const [draft, setDraft] = useState<string | null>(null)
  const { data } = side
  const monthIdx = data.months.indexOf(monthLabel(today.getFullYear(), today.getMonth()))
  const typed = monthIdx >= 0 ? data.bankBalances[String(monthIdx)] : undefined
  const anchor = pickAnchor(data)
  const anchorMonth = anchor ? parseMonthLabel(data.months[anchor.monthIdx]) : null
  const source = typed
    ? `You entered ${fmtMoney(typed.amount)} on ${MONTH_NAMES[today.getMonth()]} ${typed.day}`
    : data.linkedBank
      ? `From Books banking, as of ${data.linkedBank.asOf}`
      : anchor && anchorMonth
        ? `Carried forward from ${MONTH_NAMES[anchorMonth.month]} ${anchor.day}, ${anchorMonth.year}`
        : 'No balance entered yet, so this starts from zero'
  const commit = () => {
    if (draft === null) return
    const n = Math.round(Number(draft.replace(/[^0-9.-]/g, '')) * 100) / 100
    setDraft(null)
    if (!draft.trim() || !Number.isFinite(n) || n === Math.round(balance * 100) / 100) return
    if (monthIdx < 0) { toast.error(`${data.name} has no month for today. Extend its months in Settings first.`); return }
    side.setBalance(monthIdx, n, today.getDate())
    toast.success(`${data.name} balance set to ${fmtMoney(n)} as of today`)
  }
  return (
    <div>
      <label className="text-[12px] text-ink-2">{data.name} accounts, today<br />
        <input inputMode="decimal" disabled={readOnly} value={draft ?? String(Math.round(balance))} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setDraft(null) }}
          className="mt-1 h-10 w-40 rounded-md border border-line-strong bg-surface px-3 text-right text-lg font-semibold tabular-nums text-ink focus:border-accent focus:outline-none disabled:bg-surface-2" />
      </label>
      <p className="mt-1 text-[11px] text-ink-3">{source}{typed && !readOnly && <button type="button" className="ml-2 underline hover:text-ink" onClick={() => { side.clearBalance(monthIdx); toast.success(`${data.name} balance cleared`) }}>Clear</button>}</p>
    </div>
  )
}

export default function CashFlowClient() {
  const { data, scenarios, rates, readOnly, setBankBalance, clearBankBalance, setFlowDay } = useForecast()
  const today = useMemo(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()) }, [])
  const cal = useMemo(() => calendar(today), [today])

  // The other half of the picture: the first scenario of the other kind. The
  // open scenario saves through the shared store; this one is loaded and saved here.
  const siblingId = scenarios.find((s) => s.kind !== data.kind)?.id ?? null
  const [loaded, setLoaded] = useState<ForecastData | null>(null)
  const [failed, setFailed] = useState(false)
  const loadOther = useCallback(async () => {
    if (!siblingId) return
    try {
      const res = await fetch(`/api/forecasts/${siblingId}`, { cache: 'no-store' })
      if (!res.ok) throw new Error('load failed')
      setLoaded((await res.json()) as ForecastData)
      setFailed(false)
    } catch { setFailed(true) }
  }, [siblingId])
  useEffect(() => { void loadOther() }, [loadOther])
  const other = loaded && loaded.id === siblingId ? loaded : null

  const sides = useMemo<Side[]>(() => {
    const send = async (path: string, method: string, body?: unknown) => {
      const res = await fetch(`/api/forecasts/${siblingId}/${path}`, { method, headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined })
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error || 'Save failed')
    }
    // Show the change at once, then save it; if the save fails, say so and reload what is really stored.
    const save = (apply: (d: ForecastData) => ForecastData, request: () => Promise<void>) => {
      setLoaded((p) => (p ? apply(p) : p))
      request().catch(async (e: Error) => { toast.error(e.message); await loadOther() })
    }
    const own: Side = {
      data,
      setBalance: setBankBalance,
      clearBalance: clearBankBalance,
      moveDay: (m, day) => setFlowDay(m.section, m.row, m.monthIdx, day, 'month'),
    }
    const list = [own]
    if (other) {
      list.push({
        data: other,
        setBalance: (monthIdx, amount, day) => save((d) => ({ ...d, bankBalances: { ...d.bankBalances, [String(monthIdx)]: { amount, day } } }), () => send('bank-balances', 'PUT', { monthIndex: monthIdx, amount, day })),
        clearBalance: (monthIdx) => save((d) => { const bankBalances = { ...d.bankBalances }; delete bankBalances[String(monthIdx)]; return { ...d, bankBalances } }, () => send(`bank-balances?monthIndex=${monthIdx}`, 'DELETE')),
        moveDay: (m, day) => {
          const rowId = other.ids.rows[m.section]?.[m.row]
          if (!rowId) return
          save((d) => ({ ...d, flowDays: withFlowDay(d.flowDays, m.section, m.row, m.monthIdx, day, 'month') }), () => send('flow-days', 'PUT', { rowId, monthIndex: m.monthIdx, day, scope: 'month' }))
        },
      })
    }
    return list.sort((a, b) => (a.data.kind === 'business' ? 0 : 1) - (b.data.kind === 'business' ? 0 : 1))
  }, [data, other, siblingId, loadOther, setBankBalance, clearBankBalance, setFlowDay])

  // The slider covers every month any scenario on the page has.
  const [min, max] = useMemo(() => {
    let lo = 0, hi = 0
    for (const s of sides) {
      const first = parseMonthLabel(s.data.months[0]), last = parseMonthLabel(s.data.months[s.data.months.length - 1])
      if (first) lo = Math.min(lo, cal.offsetOf(new Date(first.year, first.month, 1)))
      if (last) hi = Math.max(hi, cal.offsetOf(new Date(last.year, last.month, daysInMonth(last))))
    }
    return [lo, Math.max(lo, hi - SPAN)]
  }, [sides, cal])
  // Left edge of the chart in days from today. It follows the hand exactly while
  // the chart is being pulled, and rests on a whole day.
  const home = clamp(-7, min, max)
  const [wanted, setView] = useState(-7)
  const view = clamp(wanted, min, max)
  const start = Math.round(view)
  const laneStart = Math.floor(view) - 1
  const [drag, setDrag] = useState<Drag | null>(null)

  const lanes = useMemo(() => sides.map((s) => buildLane(s.data, rates, today, laneStart, SPAN + 3, drag, 1)), [sides, rates, today, laneStart, drag])
  // The headline never depends on where the timeline is scrolled: always the next 30 days from today.
  const ahead = useMemo(() => sides.map((s) => buildLane(s.data, rates, today, 0, 30, null)), [sides, rates, today])
  const tight = ahead.reduce((a, b) => (b.low.bal < a.low.bal ? b : a))

  const dropAt = useMemo(() => {
    if (!drag) return null
    const month = parseMonthLabel(sides.find((s) => s.data.id === drag.side)?.data.months[drag.monthIdx])
    return month ? { laneId: drag.side, off: cal.offsetOf(new Date(month.year, month.month, drag.day)) } : null
  }, [drag, sides, cal])

  const dragTo = (off: number) => {
    if (!drag) return
    const side = sides.find((s) => s.data.id === drag.side)
    const month = side ? parseMonthLabel(side.data.months[drag.monthIdx]) : null
    if (!month) return
    // A line belongs to its month, so a pill stops at that month's first and last day.
    const d = cal.dateAt(off)
    const diff = d.getFullYear() * 12 + d.getMonth() - (month.year * 12 + month.month)
    const day = diff < 0 ? 1 : diff > 0 ? daysInMonth(month) : d.getDate()
    if (day !== drag.day) setDrag({ ...drag, day })
  }
  const dragEnd = () => {
    if (!drag) return
    if (drag.day !== drag.from) sides.find((s) => s.data.id === drag.side)?.moveDay(drag, drag.day)
    setDrag(null)
  }

  return (
    <div>
      <Hero asOf={false} label="Tightest point in the next 30 days" value={fmtMoney(tight.low.bal)} negative={tight.low.bal < 0}
        badge={`${tight.name}, ${cal.label(tight.low.off)}`} badgeTone={tight.low.bal < 0 ? 'red' : 'muted'}
        sub="From the balances you have today, through every line that moves money" />

      <Card className="mb-4" title="What do you have right now?">
        <div className="flex flex-wrap items-start gap-6">
          {sides.map((s, i) => <BalanceBox key={s.data.id} side={s} balance={ahead[i].today} today={today} readOnly={readOnly} />)}
          <p className="max-w-sm pt-5 text-[12px] text-ink-2">Type what your bank shows and press Enter. The timeline runs forward and backward from these numbers, so it does not matter if the bank feed is out of date.</p>
        </div>
        {siblingId && !other && <p className="mt-3 text-[12px] text-ink-2">{failed ? <>The other scenario could not be loaded. <button type="button" className="underline hover:text-ink" onClick={() => void loadOther()}>Try again</button></> : 'Loading the other scenario…'}</p>}
      </Card>

      <MetricGrid metrics={ahead.flatMap((l) => [
        { label: `${l.name} low`, value: fmtMoney(l.low.bal), sub: cal.label(l.low.off), neg: l.low.bal < 0 },
        { label: `${l.name} in 30 days`, value: fmtMoney(l.end), sub: cal.label(30), neg: l.end < 0 },
      ])} />

      <Card className="mb-4" title={`${cal.label(start) === 'today' ? 'Today' : cal.label(start)} to ${cal.label(start + SPAN)}`}
        // Always in the layout, only hidden, so the card does not change height when it appears.
        action={<button type="button" disabled={Math.abs(view - home) <= 0.5} className="h-7 rounded-md border border-line-strong bg-surface px-2.5 text-[12px] text-ink transition-opacity hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-0" onClick={() => setView(home)}>Back to today</button>}>
        <div className="overflow-x-auto">
          <Timeline lanes={lanes} today={today} view={view} span={SPAN} dragKey={drag ? `${drag.side}/${drag.key}` : null} dropAt={dropAt} canDrag={!readOnly}
            onDragStart={(laneId, chip) => chip.move && setDrag({ ...chip.move, side: laneId, key: chip.key, from: cal.dateAt(chip.off).getDate(), day: cal.dateAt(chip.off).getDate() })}
            onDragTo={dragTo} onDragEnd={dragEnd} onPan={(v, settle) => setView(settle ? Math.round(clamp(v, min, max)) : clamp(v, min, max))} />
        </div>
        <p className="mt-2 text-[12px] text-ink-2">Pull the chart left or right to move through time. Drag a pill to change the day it lands that month. Lines and amounts come from the Income and Expenses pages; the shaded part is before today.</p>
      </Card>
    </div>
  )
}
