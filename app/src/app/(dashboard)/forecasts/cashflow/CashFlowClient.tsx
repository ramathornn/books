'use client'

import { useMemo, useState } from 'react'
import { useForecast } from '@/components/forecasts/ForecastProvider'
import { AreaChart, BarChart, CHART_COLORS } from '@/components/forecasts/charts'
import CashFlowChart from '@/components/forecasts/CashFlowChart'
import CashFlowTimeline from '@/components/forecasts/CashFlowTimeline'
import { Card, Hero, iconBtnDanger, TrashIcon } from '@/components/forecasts/ui'
import { fmtMoney } from '@/lib/forecasts/computed'
import { balanceAt, buildEvents, computeBase, pickAnchor } from '@/lib/forecasts/dailyBalance'
import { currentMonthIndex, daysInMonth } from '@/lib/forecasts/months'
import { toast } from '@/lib/toast'

export default function CashFlowClient() {
  const { data, computed, rates, asOfIndex, asOfPicked, showTable, showCharts, setBankBalance, clearBankBalance, readOnly } = useForecast()
  const { viewMonths, viewNet, viewBalance, ratio, from, endingBalance, totalIncome, totalExpenses } = computed
  const todayIdx = currentMonthIndex(data.months)
  // Headline reports the balance as of today (to the day, same as the timeline)
  // until the user picks a month, then that month's ending balance.
  const todayBalance = useMemo(() => {
    const events = buildEvents(data, rates)
    const d = new Date()
    return balanceAt(computeBase(events, pickAnchor(data)), events, new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59))
  }, [data, rates])
  const balanceIdx = asOfPicked ? asOfIndex : todayIdx
  const asOfTo = Math.max(from, balanceIdx)
  const lastBalance = asOfPicked ? endingBalance[balanceIdx] ?? 0 : todayBalance
  const sumNet = totalIncome.slice(from, asOfTo + 1).reduce((a, b) => a + b, 0) - totalExpenses.slice(from, asOfTo + 1).reduce((a, b) => a + b, 0)
  const asOfLabel = data.months[balanceIdx] ?? ''
  const [view, setView] = useState<'timeline' | 'monthly'>('timeline')
  const minBal = Math.min(...viewBalance), maxBal = Math.max(...viewBalance)

  const [showRecord, setShowRecord] = useState(false)
  const [recordMonth, setRecordMonth] = useState(todayIdx)
  const [recordDay, setRecordDay] = useState(new Date().getDate())
  const [recordAmount, setRecordAmount] = useState('')
  const [pulling, setPulling] = useState(false)

  // Books is the source of truth for cash: sum of bank-account GL balances as of the chosen day.
  const pullFromBooks = async () => {
    setPulling(true)
    try {
      const p = data.months[recordMonth]
      const m = /^(\w+)'(\d+)$/.exec(p ?? '')
      const monthNum = m ? ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(m[1]) + 1 : 0
      const asOf = m ? `20${m[2]}-${String(monthNum).padStart(2, '0')}-${String(recordDay).padStart(2, '0')}` : ''
      const res = await fetch(`/api/forecasts/books/cash?asOf=${asOf}`, { cache: 'no-store' })
      if (!res.ok) throw new Error((await res.json()).error || 'Could not read Books balances')
      const { data: d } = await res.json()
      setRecordAmount(String(d.total))
      toast.success(`Books cash on hand ${fmtMoney(d.total)} across ${d.accounts.length} account${d.accounts.length === 1 ? '' : 's'}`)
    } catch (e) { toast.error((e as Error).message) } finally { setPulling(false) }
  }

  const snapshots = Object.entries(data.bankBalances).map(([idx, s]) => ({ idx: Number(idx), ...s, label: data.months[Number(idx)] })).filter((s) => s.label).sort((a, b) => a.idx - b.idx)

  const handleRecord = () => {
    const val = parseFloat(recordAmount)
    if (!Number.isFinite(val)) return
    const day = Math.min(Math.max(1, recordDay), daysInMonth(data.months[recordMonth]))
    setBankBalance(recordMonth, val, day)
    toast.success(`Balance recorded: ${fmtMoney(val)} at ${data.months[recordMonth]} ${day}`)
    setShowRecord(false); setRecordAmount('')
  }

  const tab = (v: typeof view) => `rounded-md px-3 py-1.5 text-[13px] ${view === v ? 'bg-accent text-white' : 'text-ink-2 hover:bg-surface-2'}`
  const input = 'h-9 rounded-md border border-line-strong px-2 text-sm focus:border-accent focus:outline-none'

  return (
    <div>
      <Hero asOfToday label={`Balance as of ${asOfPicked ? asOfLabel : 'today'}`} value={fmtMoney(lastBalance)} negative={lastBalance < 0} badge={`${sumNet >= 0 ? '▲' : '▼'} ${fmtMoney(sumNet)} net`} badgeTone={sumNet >= 0 ? 'green' : 'red'}
        sub={<>{asOfPicked ? `Projected to end of ${asOfLabel} · ` : ''}Peak {fmtMoney(maxBal)} ({viewMonths[viewBalance.indexOf(maxBal)]}) · Low {fmtMoney(minBal)} ({viewMonths[viewBalance.indexOf(minBal)]})</>} />

      {showCharts && <Card className="mb-6" title="Expected balance"><CashFlowChart /></Card>}

      <div className={`mb-4 inline-flex rounded-md border border-line bg-surface p-0.5 ${showTable ? '' : 'hidden'}`}>
        <button type="button" className={tab('timeline')} onClick={() => setView('timeline')}>Timeline</button>
        <button type="button" className={tab('monthly')} onClick={() => setView('monthly')}>Monthly</button>
      </div>

      {showTable && view === 'timeline' && <div className="mb-6"><CashFlowTimeline /></div>}

      <Card className="mb-6" title="Cash on hand" action={!readOnly && (
        <button type="button" onClick={() => { setShowRecord(!showRecord); setRecordMonth(todayIdx); setRecordDay(new Date().getDate()) }} className="rounded-md border border-line-strong px-3 py-1.5 text-sm text-ink hover:bg-surface-2">{showRecord ? 'Cancel' : 'Record balance'}</button>
      )}>
        {showRecord && (
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <label className="text-[12px] text-ink-2">Month<br /><select value={recordMonth} onChange={(e) => setRecordMonth(Number(e.target.value))} className={input}>{data.months.map((m, i) => <option key={i} value={i}>{m}</option>)}</select></label>
            <label className="text-[12px] text-ink-2">Day<br /><select value={recordDay} onChange={(e) => setRecordDay(Number(e.target.value))} className={input}>{Array.from({ length: daysInMonth(data.months[recordMonth]) }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}</select></label>
            <label className="text-[12px] text-ink-2">Balance<br /><input type="number" step="any" autoFocus value={recordAmount} onChange={(e) => setRecordAmount(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleRecord(); if (e.key === 'Escape') setShowRecord(false) }} placeholder="e.g. 25000" className={`${input} w-40`} /></label>
            <button type="button" onClick={() => void pullFromBooks()} disabled={pulling} className="h-9 rounded-md border border-line-strong px-3 text-sm text-ink hover:bg-surface-2 disabled:opacity-50">{pulling ? 'Reading…' : 'Use Books balance'}</button>
            <button type="button" onClick={handleRecord} className="h-9 rounded-md bg-accent-hover px-4 text-sm font-medium text-white hover:bg-accent-hover">Save</button>
          </div>
        )}
        {data.linkedBank && (
          <div className="mb-2 flex items-center gap-3 rounded-md bg-accent-soft/60 px-3 py-2 text-sm">
            <span className="h-2 w-2 rounded-full bg-accent" />
            <span className="text-ink">Anchored to Books banking as of {data.linkedBank.asOf}</span>
            <span className="ml-auto font-medium tabular-nums text-ink">{fmtMoney(data.linkedBank.amount)}</span>
          </div>
        )}
        {snapshots.length > 0 && (
          <ul className="mb-2 divide-y divide-line">
            {snapshots.map((s) => (
              <li key={s.idx} className="flex items-center gap-3 py-1.5 text-sm">
                <span className="h-2 w-2 rounded-full bg-accent" />
                <span className="text-ink-2">{s.label} · {s.day}</span>
                <span className="ml-auto font-medium tabular-nums text-ink">{fmtMoney(s.amount)}</span>
                {!readOnly && <button type="button" className={iconBtnDanger} title="Remove" onClick={() => { clearBankBalance(s.idx); toast.success(`Removed snapshot at ${s.label}`) }}><TrashIcon /></button>}
              </li>
            ))}
          </ul>
        )}
        <p className="text-[12px] text-ink-2">{data.linkedBank || data.booksLinked ? 'This scenario anchors to your Books bank balances automatically. Record a balance only to override a specific month.' : 'Record your total cash across all accounts to anchor the projection. Future months recalculate from that point.'}</p>
      </Card>

      {showCharts && (view === 'monthly' || !showTable) && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Income / expense ratio"><AreaChart data={viewMonths.map((m, i) => ({ month: m, Ratio: Math.round(ratio[i] * 100) / 100, 'Break even': 1 }))} areas={[{ dataKey: 'Ratio', color: CHART_COLORS[1] }, { dataKey: 'Break even', color: CHART_COLORS[4] }]} height={240} yFormatter={(v) => `${v.toFixed(1)}x`} valueFormatter={(v) => `${v.toFixed(2)}x`} /></Card>
          <Card title="Monthly surplus / deficit"><BarChart data={viewMonths.map((m, i) => ({ month: m, Amount: viewNet[i] }))} bars={[{ dataKey: 'Amount', name: 'Surplus / deficit', color: CHART_COLORS[1] }]} colorByValue height={240} /></Card>
        </div>
      )}
    </div>
  )
}
