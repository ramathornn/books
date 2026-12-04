'use client'

import { useMemo, useState } from 'react'
import { useForecast } from '@/components/forecasts/ForecastProvider'
import { AreaChart, CHART_COLORS, DonutChart } from '@/components/forecasts/charts'
import { AddButton, Card, CategoryBars, Hero, iconBtnDanger, LinkedBadge, MetricGrid, RenameControl, SectionTitle, TrashIcon } from '@/components/forecasts/ui'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import type { Asset } from '@/lib/forecasts/types'
import { fmtMoney } from '@/lib/forecasts/computed'
import { toast } from '@/lib/toast'

const TYPES: { value: Asset['type']; label: string }[] = [
  { value: 'property', label: 'Property' }, { value: 'vehicle', label: 'Vehicle' }, { value: 'investment', label: 'Investment' }, { value: 'cash', label: 'Cash' }, { value: 'other', label: 'Other' },
]
const typeLabel = (t: string) => TYPES.find((x) => x.value === t)?.label ?? 'Other'

const CADENCES: { value: Asset['reviewCadence']; label: string }[] = [
  { value: 'monthly', label: 'Review monthly' }, { value: 'quarterly', label: 'Review quarterly' },
  { value: 'annual', label: 'Review yearly' }, { value: 'none', label: 'No review' },
]
const CADENCE_DAYS: Record<string, number> = { monthly: 30, quarterly: 91, annual: 365 }

/** "Valued 12 days ago" / "Never re-valued", flagged stale once the cadence has elapsed. */
function valuationStatus(a: Asset): { label: string; stale: boolean } {
  const last = a.valuations.at(-1)
  if (!last) return { label: 'Never re-valued — still the figure you typed', stale: a.reviewCadence !== 'none' }
  const days = Math.floor((Date.now() - new Date(last.asOf).getTime()) / 86400000)
  const window = CADENCE_DAYS[a.reviewCadence] ?? null
  const stale = window !== null && days >= window
  const ago = days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
  return { label: `Valued ${ago}${last.source === 'agent' ? ' by agent' : ''}${stale ? ' · due for review' : ''}`, stale }
}

export default function AssetsClient() {
  const { data, computed, asOfIndex, showTable, showCharts, addAsset, updateAsset, removeAsset, renameAsset, readOnly } = useForecast()
  const { assetsByType, debtBalances, viewMonths, netWorthSeries, assetValueSeries, liabilitySeries, from } = computed
  // Headline figures are reported at the selected month, not just today.
  const netWorth = netWorthSeries[asOfIndex] ?? 0
  const totalAssetValue = assetValueSeries[asOfIndex] ?? 0
  const totalLiabilities = liabilitySeries[asOfIndex] ?? 0
  const asOfLabel = data.months[asOfIndex] ?? ''
  const [showAdd, setShowAdd] = useState(false)
  // Net worth = (assets + cash) − debts, so the gross side is just net + debts.
  const netWorthData = useMemo(() => viewMonths.map((month, i) => {
    const net = netWorthSeries[from + i] ?? 0
    const debts = liabilitySeries[from + i] ?? 0
    return { month, 'Net worth': Math.round(net), 'Assets + cash': Math.round(net + debts), Debts: Math.round(debts) }
  }), [viewMonths, netWorthSeries, liabilitySeries, from])
  const [form, setForm] = useState({ name: '', value: '', type: 'other' as Asset['type'], linkedDebt: '' })
  const [confirmKey, setConfirmKey] = useState<string | null>(null)
  const [editingValue, setEditingValue] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const entries = Object.entries(data.assets)
  const debtKeys = Object.keys(data.receivables)
  const input = 'h-9 rounded-md border border-line-strong px-2 text-sm focus:border-accent focus:outline-none'

  const submit = async () => {
    if (!form.name.trim()) return
    if (await addAsset(form.name, parseFloat(form.value) || 0, form.type, form.linkedDebt || null)) {
      toast.success(`Added ${form.name.trim()}`); setForm({ name: '', value: '', type: 'other', linkedDebt: '' }); setShowAdd(false)
    }
  }
  const byType = Object.entries(assetsByType).map(([t, items]) => ({ name: typeLabel(t), total: items.reduce((s, a) => s + a.value, 0) })).filter((d) => d.total > 0).sort((a, b) => b.total - a.total)

  return (
    <div>
      <Hero label="Total asset value" value={fmtMoney(totalAssetValue)} badge={`Net worth ${fmtMoney(netWorth)}`} badgeTone={netWorth >= 0 ? 'green' : 'red'} sub={<>{entries.length} assets · {fmtMoney(totalLiabilities)} in liabilities · As at end of {asOfLabel}</>} />
      <MetricGrid metrics={[
        { label: 'Total assets', value: fmtMoney(totalAssetValue), sub: `${entries.length} assets` },
        { label: 'Total liabilities', value: fmtMoney(totalLiabilities), sub: `${debtKeys.filter((k) => ((debtBalances[k] || [])[asOfIndex] || 0) > 0).length} active debts`, neg: totalLiabilities > 0 },
        { label: 'Net worth', value: fmtMoney(netWorth), sub: 'Assets − liabilities', neg: netWorth < 0 },
      ]} />

{showCharts && (
      <Card title="Net worth over time" className="mb-6">
        <AreaChart
          data={netWorthData}
          areas={[
            { dataKey: 'Net worth', color: CHART_COLORS[0] },
            { dataKey: 'Assets + cash', color: CHART_COLORS[1] },
            { dataKey: 'Debts', color: CHART_COLORS[4] },
          ]}
          height={280}
        />
        <p className="mt-2 text-[12px] text-ink-2">
          Assets are carried at their most recent valuation as of each month, plus projected cash, minus outstanding debt. Re-value an asset and the line steps at that date rather than rewriting history.
        </p>
      </Card>
      )}

      <div className={`mb-3 flex items-start justify-between gap-3 ${showTable ? '' : 'hidden'}`}>
        <SectionTitle sub="Click a value to edit it · Link a debt to see equity">Assets</SectionTitle>
        {!readOnly && <AddButton onClick={() => setShowAdd(true)}>Add asset</AddButton>}
      </div>
      {showAdd && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <input autoFocus placeholder="Asset name…" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') void submit(); if (e.key === 'Escape') setShowAdd(false) }} className={`${input} min-w-[200px]`} />
          <input type="number" placeholder="Value" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') void submit() }} className={`${input} w-32`} />
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Asset['type'] })} className={input}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
          <select value={form.linkedDebt} onChange={(e) => setForm({ ...form, linkedDebt: e.target.value })} className={input}><option value="">No linked debt</option>{debtKeys.map((k) => <option key={k}>{k}</option>)}</select>
          <button type="button" onClick={() => void submit()} className="h-9 rounded-md bg-accent-hover px-3 text-sm font-medium text-white hover:bg-accent-hover">Add</button>
          <button type="button" onClick={() => setShowAdd(false)} className="h-9 rounded-md border border-line-strong px-3 text-sm text-ink-2 hover:bg-surface-2">Cancel</button>
        </div>
      )}

      <div className={`mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 ${showTable ? '' : 'hidden'}`}>
        {entries.map(([name, a], i) => {
          const linkedBalance = a.linkedDebt ? Math.max(0, (debtBalances[a.linkedDebt] || [])[asOfIndex] || 0) : 0
          const equity = a.value - linkedBalance
          return (
            <div key={name} className="rounded-lg border border-line bg-surface p-4">
              <div className="mb-2 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                <span className="flex-1 truncate text-sm font-medium text-ink">{name}</span>
                {a.linkedDebt && <LinkedBadge to={`${a.linkedDebt} (debt)`} />}
                {!readOnly && <RenameControl value={name} onRename={(n) => { renameAsset(name, n); toast.success(`Renamed to ${n}`) }} />}
                {!readOnly && <button type="button" className={iconBtnDanger} title="Delete" onClick={() => setConfirmKey(name)}><TrashIcon /></button>}
              </div>
              {editingValue === name ? (
                <div className="mb-2 flex items-center gap-1">
                  <input autoFocus type="number" value={editValue} onChange={(e) => setEditValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { const v = parseFloat(editValue); if (Number.isFinite(v)) updateAsset(name, { value: v }); setEditingValue(null) } if (e.key === 'Escape') setEditingValue(null) }} onBlur={() => setEditingValue(null)} className={`${input} w-36`} />
                </div>
              ) : (
                <button type="button" disabled={readOnly} onClick={() => { setEditingValue(name); setEditValue(String(a.value)) }} className="mb-2 text-xl font-semibold tabular-nums text-ink hover:text-accent-text disabled:hover:text-ink">{fmtMoney(a.value)}</button>
              )}
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-2">
                <select value={a.type} disabled={readOnly} onChange={(e) => updateAsset(name, { type: e.target.value as Asset['type'] })} className="h-7 rounded-md border border-line-strong bg-surface px-1 text-[12px]">{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
                <select value={a.linkedDebt ?? ''} disabled={readOnly} onChange={(e) => { updateAsset(name, { linkedDebt: e.target.value || null }); toast.success(e.target.value ? `Linked to ${e.target.value}` : 'Unlinked') }} className="h-7 rounded-md border border-line-strong bg-surface px-1 text-[12px]"><option value="">No linked debt</option>{debtKeys.map((k) => <option key={k}>{k}</option>)}</select>
                <select value={a.reviewCadence} disabled={readOnly} title="How often this value should be re-checked" onChange={(e) => { updateAsset(name, { reviewCadence: e.target.value as Asset['reviewCadence'] }); toast.success('Review cadence updated') }} className="h-7 rounded-md border border-line-strong bg-surface px-1 text-[12px]">
                  {CADENCES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <p className={`mt-2 text-[12px] ${valuationStatus(a).stale ? 'text-danger' : 'text-ink-3'}`}>{valuationStatus(a).label}</p>
              {a.linkedDebt && <p className="mt-2 text-[12px]">Owes {fmtMoney(linkedBalance)} · <span className={equity >= 0 ? 'text-ok' : 'text-danger'}>Equity {fmtMoney(equity)}</span></p>}
            </div>
          )
        })}
        {!entries.length && !showAdd && <p className="text-sm text-ink-3">No assets yet.</p>}
      </div>

      {showCharts && byType.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
          <Card title="Asset breakdown"><CategoryBars items={byType} colors={CHART_COLORS} /></Card>
          <Card title="Allocation"><DonutChart data={byType.map((d) => ({ name: d.name, value: d.total }))} /></Card>
        </div>
      )}

      <ConfirmDialog isOpen={!!confirmKey} title={`Delete "${confirmKey ?? ''}"?`} message="This asset will be permanently removed." confirmLabel="Delete" variant="danger"
        onConfirm={() => { if (confirmKey) { removeAsset(confirmKey); toast.success(`Deleted ${confirmKey}`) } setConfirmKey(null) }} onCancel={() => setConfirmKey(null)} />
    </div>
  )
}
