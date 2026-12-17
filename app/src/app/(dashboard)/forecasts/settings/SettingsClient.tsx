'use client'

import { useEffect, useState } from 'react'
import { useForecast } from '@/components/forecasts/ForecastProvider'
import { Card } from '@/components/forecasts/ui'
import { resolveValue } from '@/lib/forecasts/formula'
import { convertToCAD } from '@/lib/forecasts/currency'
import { toast } from '@/lib/toast'
import { currentMonthIndex } from '@/lib/forecasts/months'

// Scenario-level settings: name, FX overrides, workbook length, and exports.
// AI advisor, data-path, and API-key settings from WealthPilot are intentionally
// absent: Books owns storage and auth.
export default function SettingsClient() {
  const { data, rates, renameScenario, setRateOverride, extendMonths, setBooksLinked, detachFromBooks, pullBooksMonth, setSalaryMethod, setSetAsideMethod, setOwnerPayAccounts, readOnly } = useForecast()
  const [glAccounts, setGlAccounts] = useState<{ id: string; accountNumber: string; accountName: string; accountClass: string }[]>([])
  const [ownerPay, setOwnerPay] = useState<string[]>(data.ownerPayGlAccountIds)
  const [glFilter, setGlFilter] = useState('')
  useEffect(() => {
    let cancelled = false
    fetch('/api/gl-accounts', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : { data: [] })).then((j) => { if (!cancelled) setGlAccounts(j.data ?? []) }).catch(() => {})
    return () => { cancelled = true }
  }, [])
  const [name, setName] = useState(data.name)
  const hasBooksRows = data.booksLinked || data.ownerPayGlAccountIds.length > 0
  const [busy, setBusy] = useState(false)
  const [pullIdx, setPullIdx] = useState(() => Math.max(0, Math.min(data.months.length - 1, currentMonthIndex(data.months))))
  const detach = async () => {
    if (!window.confirm('Detach this scenario from Books?\n\nEvery number Books is supplying right now is copied into ordinary rows you can edit, and Books stops updating them. You can link again later.')) return
    setBusy(true)
    const ok = await detachFromBooks()
    setBusy(false)
    if (ok) { setOwnerPay([]); toast.success('Detached from Books. Every cell is yours to edit.') }
  }
  const pull = async () => {
    const label = data.months[pullIdx]
    if (!window.confirm(`Overwrite ${label} with what Books has for it?\n\nRows Books knows about (clients, bills, recurring items, spend categories) get its number for ${label}. Rows you created yourself, and every other month, are left alone.`)) return
    setBusy(true)
    const rows = await pullBooksMonth(pullIdx)
    setBusy(false)
    if (rows !== null) toast.success(`${label} updated from Books (${rows} row${rows === 1 ? '' : 's'})`)
  }
  const [usd, setUsd] = useState(data.rateOverrides.USD ? String(data.rateOverrides.USD) : '')
  const [eur, setEur] = useState(data.rateOverrides.EUR ? String(data.rateOverrides.EUR) : '')
  const [months, setMonths] = useState(String(data.months.length))
  const input = 'h-9 rounded-md border border-line-strong px-2 text-sm focus:border-accent focus:outline-none disabled:bg-surface-2'
  const btn = 'h-9 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink hover:bg-surface-2 disabled:opacity-50'

  const download = (filename: string, content: string, type: string) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([content], { type }))
    a.download = filename
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const stamp = new Date().toISOString().slice(0, 10)
  const exportJson = () => { const { ids: _ids, ...rest } = data; void _ids; download(`forecast-${data.name.toLowerCase()}-${stamp}.json`, JSON.stringify(rest, null, 2), 'application/json') }
  const exportCsv = () => {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`
    const lines = [['Section', 'Row', 'Currency', ...data.months].map(esc).join(',')]
    const push = (section: string, rows: Record<string, (number | string)[] | null>, cur?: Record<string, string>) => {
      for (const [k, arr] of Object.entries(rows)) {
        if (!arr || k.startsWith('_')) continue
        const vals = arr.map((v, i) => { const n = resolveValue(v, data, i); return section === 'income' ? convertToCAD(n, cur?.[k] || 'CAD', rates) : n })
        lines.push([esc(section), esc(k), esc(cur?.[k] || 'CAD'), ...vals.map((v) => String(Math.round(v * 100) / 100))].join(','))
      }
    }
    push('income', data.income, data.incomeCurrencies); push('expenses', data.expenses); push('debts', data.receivables)
    download(`forecast-${data.name.toLowerCase()}-${stamp}.csv`, lines.join('\n'), 'text/csv')
  }

  return (
    <div className="max-w-2xl space-y-4">
      <Card title="Scenario">
        <div className="flex items-end gap-2">
          <label className="text-sm text-ink-2">Name<br /><input value={name} disabled={readOnly} onChange={(e) => setName(e.target.value)} className={`${input} mt-1 w-64`} /></label>
          <button type="button" className={btn} disabled={readOnly || !name.trim() || name.trim() === data.name} onClick={() => { renameScenario(name.trim()); toast.success('Scenario renamed') }}>Save</button>
        </div>
        <p className="mt-2 text-[12px] text-ink-2">Workbook runs {data.months[0]} to {data.months[data.months.length - 1]} ({data.months.length} months).</p>
        <div className="mt-2 flex items-end gap-2">
          <label className="text-sm text-ink-2">Months<br /><input type="number" min={data.months.length} max={240} value={months} disabled={readOnly} onChange={(e) => setMonths(e.target.value)} className={`${input} mt-1 w-28`} /></label>
          <button type="button" className={btn} disabled={readOnly || !(parseInt(months, 10) > data.months.length)} onClick={() => { extendMonths(parseInt(months, 10)); toast.success('Workbook extended') }}>Extend</button>
        </div>
      </Card>

      <Card title="Books link">
        {hasBooksRows ? (
          <div>
            <p className="text-sm font-medium text-ink">Books is supplying rows in this scenario</p>
            <p className="mt-1 text-[12px] text-ink-2">Rows tagged Books are rebuilt from invoices, bills, recurring items and categorized spend every time the page loads, and past, current and scheduled months are locked. Detach to keep the numbers you see today as ordinary rows where every month is yours to edit. Books stops updating them; you pull a month in when you want it.{data.ownerPayGlAccountIds.length > 0 ? ' The owner pay accounts below are cleared too, and the From Business row keeps its current numbers.' : ''}</p>
            <button type="button" className={`${btn} mt-3`} disabled={readOnly || busy} onClick={detach}>{busy ? 'Detaching…' : 'Detach and keep the numbers'}</button>
          </div>
        ) : (
          <div>
            <p className="text-sm font-medium text-ink">This scenario is yours to edit</p>
            <p className="mt-1 text-[12px] text-ink-2">Books does not change any row here on its own.{data.kind === 'business' ? ' Cash on hand still follows your Books bank balances.' : ''}</p>
          </div>
        )}
        {data.kind === 'business' && !data.booksLinked && (
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-sm font-medium text-ink">Pull a month from Books</p>
            <p className="mb-2 text-[12px] text-ink-2">Replaces one month with what Books has for it: payments collected and invoices expected, bills, recurring items and categorized spend. Only rows Books knows about change.</p>
            <div className="flex items-end gap-2">
              <select value={pullIdx} disabled={readOnly || busy} onChange={(e) => setPullIdx(parseInt(e.target.value, 10))} className={`${input} w-40`}>
                {data.months.map((m, i) => <option key={m} value={i}>{m}</option>)}
              </select>
              <button type="button" className={btn} disabled={readOnly || busy} onClick={pull}>{busy ? 'Working…' : 'Pull from Books'}</button>
            </div>
            <button type="button" className="mt-3 text-[12px] text-ink-2 underline hover:text-ink disabled:opacity-50" disabled={readOnly || busy} onClick={() => { if (window.confirm('Link rows to Books again?\n\nBooks will own past, current and scheduled months on its rows again, overriding what you typed there.')) { setBooksLinked(true); toast.success('Linked to Books') } }}>Link rows to Books again</button>
          </div>
        )}
        <div className="mt-4">
          <p className="text-sm font-medium text-ink">Owner pay accounts (&quot;From Business&quot; income row)</p>
          <p className="mb-2 text-[12px] text-ink-2">Pick the GL accounts where the business pays you: salary, dividends declared, shareholder loan draws. Posted activity in those accounts becomes a linked income row here, projected forward at the trailing 3-month average.</p>
          <input value={glFilter} onChange={(e) => setGlFilter(e.target.value)} placeholder="Filter accounts…" className={`${input} mb-2 w-64`} />
          <div className="max-h-48 overflow-y-auto rounded-md border border-line">
            {glAccounts.filter((a) => !glFilter || `${a.accountNumber} ${a.accountName}`.toLowerCase().includes(glFilter.toLowerCase())).map((a) => (
              <label key={a.id} className="flex cursor-pointer items-center gap-2 border-b border-line px-3 py-1.5 text-[13px] last:border-0 hover:bg-surface-2">
                <input type="checkbox" disabled={readOnly} checked={ownerPay.includes(a.id)} onChange={(e) => setOwnerPay((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))} />
                <span className="font-mono text-[12px] text-ink-2">{a.accountNumber}</span><span className="text-ink">{a.accountName}</span><span className="ml-auto text-[11px] uppercase text-ink-3">{a.accountClass}</span>
              </label>
            ))}
            {!glAccounts.length && <p className="px-3 py-2 text-[12px] text-ink-3">Loading chart of accounts…</p>}
          </div>
          <button type="button" className={`${btn} mt-2`} disabled={readOnly || JSON.stringify([...ownerPay].sort()) === JSON.stringify([...data.ownerPayGlAccountIds].sort())} onClick={() => { setOwnerPayAccounts(ownerPay); toast.success('Owner pay accounts saved') }}>Save owner pay accounts</button>
        </div>
      </Card>

      <Card title="Exchange rates">
        <p className="mb-3 text-[12px] text-ink-2">Live rates come from Books&apos; Bank of Canada feed (USD {rates.USD.toFixed(4)}, EUR {rates.EUR.toFixed(4)} CAD per unit). Set an override to plan against a fixed rate; clear it to follow Books again.</p>
        <div className="flex flex-wrap items-end gap-2">
          {([['USD', usd, setUsd], ['EUR', eur, setEur]] as const).map(([ccy, val, set]) => (
            <div key={ccy} className="flex items-end gap-1">
              <label className="text-sm text-ink-2">{ccy} override<br /><input type="number" step="0.0001" value={val} disabled={readOnly} placeholder="follow Books" onChange={(e) => set(e.target.value)} className={`${input} mt-1 w-36`} /></label>
              <button type="button" className={btn} disabled={readOnly} onClick={() => { const n = parseFloat(val); setRateOverride(ccy, Number.isFinite(n) && n > 0 ? n : null); toast.success(Number.isFinite(n) && n > 0 ? `${ccy} fixed at ${n}` : `${ccy} follows Books`) }}>Apply</button>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Export">
        <div className="flex gap-2">
          <button type="button" className={btn} onClick={exportCsv}>Download CSV</button>
          <button type="button" className={btn} onClick={exportJson}>Download JSON</button>
        </div>
        <p className="mt-2 text-[12px] text-ink-2">CSV resolves formulas and converts income to CAD. JSON is the raw scenario, formulas included.</p>
      </Card>

      <Card title="Salary method">
        <div className="flex gap-2">
          {(['dividend', 'salary'] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={readOnly}
              onClick={() => { setSalaryMethod(m); toast.success(m === 'dividend' ? 'Paying yourself by dividend' : 'Paying yourself by salary') }}
              className={`rounded-md border px-3 py-1.5 text-sm capitalize disabled:cursor-not-allowed disabled:opacity-50 ${data.salaryMethod === m ? 'border-accent bg-accent-soft font-medium text-accent-text' : 'border-line-strong bg-surface text-ink hover:bg-surface-2'}`}
            >
              {m}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-ink-2">
          How you take money out of the business. <span className="font-medium">Dividend</span> adds a CRA fiscal-year set-aside row to the personal Expenses page — the tax to hold back on the withdrawal that funds your spending. <span className="font-medium">Salary</span> hides it, since payroll withholds at source.
        </p>

        {data.salaryMethod === 'dividend' && (
          <div className="mt-4 border-t border-line pt-4">
            <p className="mb-2 text-[13px] font-medium text-ink">Set-aside calculation</p>
            <div className="flex gap-2">
              {([
                { value: 'cumulative', label: 'Auto (bracket-aware)' },
                { value: 'flat', label: 'Flat rate' },
              ] as const).map((m) => (
                <button
                  key={m.value}
                  type="button"
                  disabled={readOnly}
                  onClick={() => { setSetAsideMethod(m.value); toast.success(m.value === 'flat' ? 'Flat rate — reserves evenly' : 'Auto — follows the brackets') }}
                  className={`rounded-md border px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${data.setAsideMethod === m.value ? 'border-accent bg-accent-soft font-medium text-accent-text' : 'border-line-strong bg-surface text-ink hover:bg-surface-2'}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-ink-2">
              <span className="font-medium">Auto</span> walks the progressive brackets month by month, so the reserve starts low in January and climbs. <span className="font-medium">Flat</span> annualizes your current run rate and reserves the same rate every month — safer when you start mid-year, because it never hands out the early-bracket discount.
            </p>
          </div>
        )}
      </Card>
    </div>
  )
}
