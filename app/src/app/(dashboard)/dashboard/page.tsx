export const dynamic = 'force-dynamic'

import type { Metadata } from 'next'
import Link from 'next/link'
import prisma from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { formatCurrency } from '@/lib/utils'
import CreateNewDropdown from '@/components/ui/CreateNewDropdown'
import DateRangeSelector from '@/components/ui/DateRangeSelector'
import ProfitFilterPopover from '@/components/dashboard/ProfitFilterPopover'
import {
  resolveDateRange,
  isValidRangeKey,
  type DateRangeKey,
} from '@/lib/dateRanges'
import { SUPPORTED_CURRENCIES } from '@/lib/reportCurrency'
import DashboardWidgets from './DashboardWidgets'
import { getGlDashboardFinancials } from '@/lib/dashboardGl'
import {
  RevenueExpensesChart,
  ProfitChart,
} from './DashboardCharts'

export const metadata: Metadata = {
  title: 'Dashboard',
}

type AgingKey = '0-30' | '31-60' | '61-90' | '90+'

function pickRange(raw: unknown, fallback: DateRangeKey): DateRangeKey {
  if (typeof raw === 'string' && isValidRangeKey(raw)) return raw
  return fallback
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const params = await searchParams

  // ---- Auto-pick a sensible default currency: whichever has the most outstanding,
  // falling back to whichever has the most invoice history, falling back to CAD. ----
  let currency: string
  if (typeof params.currency === 'string') {
    currency = params.currency
  } else {
    const byCurrencyOutstanding = await prisma.invoice.groupBy({
      by: ['currency'],
      where: { status: { notIn: ['paid', 'draft'] } },
      _sum: { amountDue: true },
    })
    const ranked = byCurrencyOutstanding
      .map((r) => ({
        currency: r.currency,
        amount: Number(r._sum.amountDue || 0),
      }))
      .filter((r) => r.amount > 0)
      .sort((a, b) => b.amount - a.amount)
    if (ranked.length > 0) {
      currency = ranked[0].currency
    } else {
      const byCount = await prisma.invoice.groupBy({
        by: ['currency'],
        _count: { currency: true },
        orderBy: { _count: { currency: 'desc' } },
        take: 1,
      })
      currency = byCount[0]?.currency || 'CAD'
    }
  }

  const now = new Date()

  // Resolve date ranges from URL params, or use sensible defaults.
  const profitRangeKey = pickRange(params.profitRange, 'this-year')
  const revenueRangeKey = pickRange(params.revenueRange, 'last-6-months')
  const spendingRangeKey = pickRange(params.spendingRange, 'this-year')
  const clientRangeKey = pickRange(params.clientRange, 'last-6-months')

  const revenueRange = resolveDateRange(revenueRangeKey, now)
  const spendingRange = resolveDateRange(spendingRangeKey, now)
  const clientRange = resolveDateRange(clientRangeKey, now)

  // Profit range supports either the preset key or explicit profitStart/profitEnd
  // (set by the ProfitFilterPopover) plus a month|quarter grouping.
  function parseISODate(s: string, endOfDay = false): Date | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
    const [y, m, d] = s.split('-').map(Number)
    return endOfDay
      ? new Date(y, m - 1, d, 23, 59, 59)
      : new Date(y, m - 1, d)
  }
  function toISO(d: Date): string {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }
  function fmtHuman(d: Date): string {
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  }

  const rawProfitStart =
    typeof params.profitStart === 'string' ? params.profitStart : ''
  const rawProfitEnd =
    typeof params.profitEnd === 'string' ? params.profitEnd : ''
  const customStart = parseISODate(rawProfitStart)
  const customEnd = parseISODate(rawProfitEnd, true)

  let profitRange: { start: Date; end: Date; label: string }
  if (customStart && customEnd && customStart <= customEnd) {
    profitRange = {
      start: customStart,
      end: customEnd,
      label: `for ${fmtHuman(customStart)} to ${fmtHuman(customEnd)}`,
    }
  } else {
    profitRange = resolveDateRange(profitRangeKey, now)
  }

  const profitGroupBy: 'month' | 'quarter' =
    params.profitGroupBy === 'quarter' ? 'quarter' : 'month'

  // ---- Invoices: one tile per currency (overdue + outstanding + draft) ----
  // Draft amounts are hidden from accountant (read-only) sessions.
  const session = await auth()
  const hideDrafts = session?.user?.role === 'accountant'
  const outstandingCurrencies = ['CAD', 'USD', 'EUR'] as const
  const [allOutstandingInvoices, allDraftInvoices] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        status: { notIn: ['paid', 'draft'] },
        currency: { in: [...outstandingCurrencies] },
      },
      select: { amountDue: true, dateDue: true, currency: true },
    }),
    hideDrafts
      ? Promise.resolve([])
      : prisma.invoice.findMany({
          where: {
            status: 'draft',
            currency: { in: [...outstandingCurrencies] },
          },
          select: { total: true, currency: true },
        }),
  ])

  const outstandingByCurrency = outstandingCurrencies.map((cur) => {
    const invs = allOutstandingInvoices.filter((i) => i.currency === cur)
    const a: Record<AgingKey, number> = {
      '0-30': 0,
      '31-60': 0,
      '61-90': 0,
      '90+': 0,
    }
    let overdue = 0
    for (const inv of invs) {
      const daysPastDue = Math.floor(
        (now.getTime() - new Date(inv.dateDue).getTime()) / (1000 * 60 * 60 * 24)
      )
      const amt = Number(inv.amountDue)
      if (daysPastDue > 0) overdue += amt
      if (daysPastDue <= 30) a['0-30'] += amt
      else if (daysPastDue <= 60) a['31-60'] += amt
      else if (daysPastDue <= 90) a['61-90'] += amt
      else a['90+'] += amt
    }
    const outstandingTotal = invs.reduce((s, i) => s + Number(i.amountDue), 0)
    const draftTotal = allDraftInvoices
      .filter((d) => d.currency === cur)
      .reduce((s, d) => s + Number(d.total), 0)
    const total = outstandingTotal + draftTotal
    return {
      currency: cur,
      aging: a,
      totalOverdue: overdue,
      totalOutstanding: outstandingTotal,
      outstandingNotOverdue: Math.max(0, outstandingTotal - overdue),
      totalDraft: draftTotal,
      total,
    }
  })

  // CAD-converted total outstanding across all currencies, used by the
  // Revenue and Expenses summary panel (which now reports in CAD).
  const totalOutstandingCad = allOutstandingInvoices.reduce(
    (sum, inv) => sum + Number(inv.amountDue) * (({ CAD: 1, USD: 1.36, EUR: 1.45 } as Record<string, number>)[inv.currency] ?? 1),
    0
  )

  // ---- Dashboard money figures from the GENERAL LEDGER (accrual), not the
  // invoice subledger. Revenue, Expenses, Profit, and Spending all come from the
  // GL income statement — the same source as Reports → Profit & Loss, so they tie
  // out to the penny — which lights up the previously dead-zero expense widgets
  // for bank-feed businesses and equals invoiced revenue for invoice-driven ones.
  // The GL is CAD, so these are CAD (no FX). ----
  const gl = await getGlDashboardFinancials({
    revenueRange,
    profitRange,
    profitGroupBy,
    spendingRange,
  })

  // ---- Revenue by client, per currency (for the widget's own date range) ----
  // We compute every supported currency up front so the widget can toggle between
  // them instantly on the client, without reloading the rest of the dashboard.
  const revenueByClientRaw = await prisma.payment.groupBy({
    by: ['clientId', 'currency'],
    where: {
      status: 'paid',
      currency: { in: [...SUPPORTED_CURRENCIES] },
      paymentDate: { gte: clientRange.start, lte: clientRange.end },
    },
    _sum: { amount: true },
  })

  const revClientIds = Array.from(
    new Set(revenueByClientRaw.map((r) => r.clientId).filter((id): id is string => !!id))
  )
  const revClients = revClientIds.length
    ? await prisma.client.findMany({
        where: { id: { in: revClientIds } },
        select: { id: true, firstName: true, lastName: true, organization: true },
      })
    : []
  const revClientMap = new Map(revClients.map((c) => [c.id, c]))
  const clientName = (id: string | null): string => {
    if (!id) return 'Unknown'
    const c = revClientMap.get(id)
    if (!c) return 'Unknown'
    return c.organization || `${c.firstName} ${c.lastName}`.trim() || 'Unknown'
  }

  const revenueByCurrency: Record<
    string,
    { topClients: { name: string; amount: number }[]; total: number }
  > = {}
  for (const cur of SUPPORTED_CURRENCIES) {
    const rows = revenueByClientRaw
      .filter((r) => r.currency === cur)
      .map((r) => ({ name: clientName(r.clientId), amount: Number(r._sum.amount || 0) }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10)
    revenueByCurrency[cur] = {
      topClients: rows,
      total: rows.reduce((sum, c) => sum + c.amount, 0),
    }
  }

  const ageBreakdown: { key: AgingKey; label: string }[] = [
    { key: '0-30', label: '0-30 Days' },
    { key: '31-60', label: '31-60 Days' },
    { key: '61-90', label: '61-90 Days' },
    { key: '90+', label: '91+ Days' },
  ]

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-8">
        <div className="flex items-center gap-2">
          <h1>Dashboard</h1>
        </div>
        <div className="flex items-center gap-5 flex-wrap">
          <CreateNewDropdown />
        </div>
      </div>

      <div className="space-y-6">
        {/* Revenue and expenses beside what you are owed */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <section className="card p-5 sm:p-6 lg:col-span-2 min-w-0">
            <div className="flex items-baseline justify-between gap-2 mb-4 flex-wrap">
              <h2>Revenue and expenses</h2>
              <span className="text-xs text-ink-2">All currencies, in CAD</span>
            </div>
            <RevenueExpensesChart
              points={gl.revenuePoints}
              totalCollected={gl.totalRevenue}
              totalExpenses={gl.totalExpenses}
              totalOutstanding={totalOutstandingCad}
              currency="CAD"
            />
          </section>

          {(() => {
            const withInvoices = outstandingByCurrency.filter((b) => b.total > 0)
            const main =
              withInvoices.find((b) => b.currency === 'CAD') ??
              [...withInvoices].sort((x, y) => y.total - x.total)[0] ??
              outstandingByCurrency[0]
            if (!main) return null
            const owed = main.totalOverdue + main.outstandingNotOverdue
            const others = withInvoices.filter((b) => b.currency !== main.currency)
            return (
              <section className="card p-5 sm:p-6 min-w-0">
                <p className="text-[13px] text-ink-2">Owed to you, in {main.currency}</p>
                <p className="text-[32px] leading-tight font-semibold tracking-tight tabular-nums text-ink">
                  {formatCurrency(owed, main.currency, { includeCode: false })}
                </p>
                <div className="flex flex-wrap gap-2 mt-2 mb-5 min-h-[22px]">
                  {main.totalOverdue > 0 && (
                    <span className="inline-flex items-center rounded-md text-[12px] font-semibold px-2 py-0.5 bg-danger-soft text-danger">
                      {formatCurrency(main.totalOverdue, main.currency, { includeCode: false })} overdue
                    </span>
                  )}
                  {main.totalDraft > 0 && (
                    <span className="inline-flex items-center rounded-md text-[12px] font-semibold px-2 py-0.5 bg-surface-3 text-ink-2">
                      {formatCurrency(main.totalDraft, main.currency, { includeCode: false })} in draft
                    </span>
                  )}
                </div>
                <dl className="space-y-3">
                  {ageBreakdown.map((row) => {
                    const amount = main.aging[row.key]
                    const pct = owed > 0 ? Math.min(100, Math.max(0, (amount / owed) * 100)) : 0
                    return (
                      <div key={row.key}>
                        <div className="flex items-center justify-between gap-4 text-[13px]">
                          <dt className="text-ink-2">{row.label}</dt>
                          <dd className="tabular-nums text-ink">
                            {formatCurrency(amount, main.currency, { includeCode: false })}
                          </dd>
                        </div>
                        <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden mt-1" aria-hidden="true">
                          <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </dl>
                {others.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-line space-y-1 text-[13px]">
                    {others.map((b) => (
                      <div key={b.currency} className="flex items-center justify-between gap-4">
                        <span className="text-ink-2">Owed in {b.currency}</span>
                        <span className="tabular-nums text-ink">
                          {formatCurrency(b.totalOverdue + b.outstandingNotOverdue, b.currency, { includeCode: false })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <Link href="/invoices" className="inline-block mt-5 text-sm font-semibold">
                  All invoices
                </Link>
              </section>
            )
          })()}
        </div>

        {/* Total Profit */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-3 gap-2">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h2>Total profit</h2>
              <ProfitFilterPopover
                triggerLabel={`${profitRange.label} (CAD)`}
                start={toISO(profitRange.start)}
                end={toISO(profitRange.end)}
                groupBy={profitGroupBy}
                currency="CAD"
                hideCurrency
              />
            </div>
            <Link href="/reports/profit-and-loss" className="text-sm font-semibold">
              Profit and loss report
            </Link>
          </div>
          <div className="card p-5 sm:p-6">
            <ProfitChart
              points={gl.profitPoints}
              totalProfit={gl.totalProfit}
              currency="CAD"
            />
          </div>
        </div>

        {/* Revenue by Client, Spending */}
        <DashboardWidgets
          revenueByCurrency={revenueByCurrency}
          revenueCurrencies={[...SUPPORTED_CURRENCIES]}
          currency={currency}
          clientRangeKey={clientRangeKey}
          clientRangeLabel={clientRange.label}
          totalSpending={gl.totalSpending}
          spendingRangeKey={spendingRangeKey}
          spendingRangeLabel={spendingRange.label}
        />
      </div>
    </div>
  )
}
