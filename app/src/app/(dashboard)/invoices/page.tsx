export const dynamic = 'force-dynamic'

import type { Metadata } from 'next'
import prisma from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { formatCurrency, formatInvoiceNumber } from '@/lib/utils'
import StatsTripletCarousel from '@/components/ui/StatsTripletCarousel'
import Link from 'next/link'
import PrimaryButton from '@/components/ui/PrimaryButton'
import InvoiceMoreActions from './InvoiceMoreActions'
import InvoicesListSection from './InvoicesListSection'

export const metadata: Metadata = {
  title: 'Invoices',
}

const DEFAULT_PER_PAGE = 50

const STATUS_PILLS = [
  { label: 'All', value: '' },
  { label: 'Draft', value: 'draft' },
  { label: 'Sent', value: 'sent' },
  { label: 'Overdue', value: 'overdue' },
  { label: 'Partially paid', value: 'partial' },
  { label: 'Paid', value: 'paid' },
]

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const params = await searchParams
  const page = Number(params.page) || 1
  const perPage = Number(params.perPage) || DEFAULT_PER_PAGE
  const search = typeof params.search === 'string' ? params.search : undefined
  const sortBy = typeof params.sortBy === 'string' ? params.sortBy : 'dateIssued'
  const sortOrder = typeof params.sortOrder === 'string' ? params.sortOrder : 'desc'

  const now = new Date()

  // Accountant (read-only) sessions never see draft invoices — drafts are
  // unsent working documents, not books-of-record.
  const session = await auth()
  const hideDrafts = session?.user?.role === 'accountant'

  // Read advanced filters from URL so SSR matches client state
  const adv = {
    status: typeof params.status === 'string' ? params.status : '',
    clientId: typeof params.clientId === 'string' ? params.clientId : '',
    dateIssuedFrom:
      typeof params.dateIssuedFrom === 'string' ? params.dateIssuedFrom : '',
    dateIssuedTo:
      typeof params.dateIssuedTo === 'string' ? params.dateIssuedTo : '',
    dateDueFrom:
      typeof params.dateDueFrom === 'string' ? params.dateDueFrom : '',
    dateDueTo: typeof params.dateDueTo === 'string' ? params.dateDueTo : '',
    amountMin: typeof params.amountMin === 'string' ? params.amountMin : '',
    amountMax: typeof params.amountMax === 'string' ? params.amountMax : '',
    currency: typeof params.currency === 'string' ? params.currency : '',
    keyword: typeof params.keyword === 'string' ? params.keyword : '',
  }

  // Build where clause -- no status filters (D1)
  const andClauses: Record<string, unknown>[] = []

  if (search) {
    andClauses.push({
      OR: [
        { invoiceNumber: { contains: search, mode: 'insensitive' } },
        { client: { firstName: { contains: search, mode: 'insensitive' } } },
        { client: { lastName: { contains: search, mode: 'insensitive' } } },
        { client: { organization: { contains: search, mode: 'insensitive' } } },
      ],
    })
  }

  if (adv.keyword) {
    andClauses.push({
      OR: [
        { invoiceNumber: { contains: adv.keyword, mode: 'insensitive' } },
        { description: { contains: adv.keyword, mode: 'insensitive' } },
        { notes: { contains: adv.keyword, mode: 'insensitive' } },
        { reference: { contains: adv.keyword, mode: 'insensitive' } },
      ],
    })
  }

  // Multi-select status, matching the effective status shown on the badges
  // (overdue is derived; sent/viewed/partial only count while not yet past due).
  const statuses = adv.status
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (statuses.length > 0) {
    const today = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    )
    const statusOr: Record<string, unknown>[] = statuses.map((s) => {
      if (s === 'overdue') {
        return {
          status: { notIn: ['paid', 'draft', 'archived', 'refunded'] },
          dateDue: { lt: today },
        }
      }
      if (s === 'paid' || s === 'draft') {
        return { status: s }
      }
      return { status: s, dateDue: { gte: today } }
    })
    andClauses.push(statusOr.length === 1 ? statusOr[0] : { OR: statusOr })
  }
  // Comma-separated: the Advanced Search client filter is a multi-select
  const clientIds = adv.clientId.split(',').filter(Boolean)
  if (clientIds.length === 1) andClauses.push({ clientId: clientIds[0] })
  else if (clientIds.length > 1) andClauses.push({ clientId: { in: clientIds } })
  if (adv.currency) andClauses.push({ currency: adv.currency })

  if (adv.dateIssuedFrom || adv.dateIssuedTo) {
    const range: Record<string, Date> = {}
    if (adv.dateIssuedFrom) range.gte = new Date(adv.dateIssuedFrom)
    if (adv.dateIssuedTo) range.lte = new Date(adv.dateIssuedTo)
    andClauses.push({ dateIssued: range })
  }

  if (adv.dateDueFrom || adv.dateDueTo) {
    const range: Record<string, Date> = {}
    if (adv.dateDueFrom) range.gte = new Date(adv.dateDueFrom)
    if (adv.dateDueTo) range.lte = new Date(adv.dateDueTo)
    andClauses.push({ dateDue: range })
  }

  if (adv.amountMin || adv.amountMax) {
    const range: Record<string, number> = {}
    if (adv.amountMin) range.gte = Number(adv.amountMin)
    if (adv.amountMax) range.lte = Number(adv.amountMax)
    andClauses.push({ total: range })
  }

  if (hideDrafts) andClauses.push({ status: { not: 'draft' } })

  const where: Record<string, unknown> =
    andClauses.length > 0 ? { AND: andClauses } : {}

  // Stats: group by currency for carousel (D4)
  const [overdueInvoices, outstandingInvoices, draftInvoices] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        status: { notIn: ['paid', 'draft', 'refunded'] },
        dateDue: { lt: now },
      },
      select: { amountDue: true, currency: true },
    }),
    prisma.invoice.findMany({
      where: {
        status: { notIn: ['paid', 'draft'] },
      },
      select: { amountDue: true, currency: true },
    }),
    hideDrafts
      ? Promise.resolve([])
      : prisma.invoice.findMany({
          where: { status: 'draft' },
          select: { total: true, currency: true },
        }),
  ])

  // Group by currency
  function groupByCurrency(items: { amount: number; currency: string }[]): { currency: string; amount: number }[] {
    const map: Record<string, number> = {}
    for (const item of items) {
      map[item.currency] = (map[item.currency] || 0) + item.amount
    }
    return Object.entries(map)
      .filter(([, v]) => v !== 0)
      .map(([currency, amount]) => ({ currency, amount }))
  }

  const overdueByC = groupByCurrency(overdueInvoices.map((i) => ({ amount: Number(i.amountDue), currency: i.currency })))
  const outstandingByC = groupByCurrency(outstandingInvoices.map((i) => ({ amount: Number(i.amountDue), currency: i.currency })))
  const draftByC = groupByCurrency(draftInvoices.map((i) => ({ amount: Number(i.total), currency: i.currency })))

  // Main list with sort (D10)
  const orderByField = ['dateIssued', 'dateDue', 'total', 'invoiceNumber'].includes(sortBy) ? sortBy : 'dateIssued'
  const totalCount = await prisma.invoice.count({ where })
  const totalPages = Math.ceil(totalCount / perPage)

  const [invoices, listTotalsByCurrency] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: {
        client: { select: { firstName: true, lastName: true, organization: true } },
        lineItems: {
          orderBy: { sortOrder: 'asc' },
          take: 1,
          select: { description: true, title: true },
        },
        payments: {
          orderBy: { paymentDate: 'desc' },
          take: 1,
          select: { paymentDate: true },
        },
      },
      orderBy: { [orderByField]: sortOrder === 'asc' ? 'asc' : 'desc' },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.invoice.groupBy({
      by: ['currency'],
      where,
      _sum: { total: true },
    }),
  ])

  const listTotals: [string, number][] = listTotalsByCurrency
    .map((r) => [r.currency, Number(r._sum.total || 0)] as [string, number])
    .filter(([, amt]) => amt !== 0)
    .sort((a, b) => b[1] - a[1])

  function clientDisplayName(client: { firstName: string; lastName: string; organization: string } | null) {
    if (!client) return 'No Client'
    if (client.organization) return client.organization
    return `${client.firstName} ${client.lastName}`.trim() || 'No Client'
  }

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <h1 className="text-2xl font-semibold text-ink">Invoices</h1>
        <div className="flex items-center gap-3 flex-wrap" data-print="hide">
          {/* D3: More Actions */}
          <InvoiceMoreActions />
          <PrimaryButton href="/invoices/new">New Invoice</PrimaryButton>
        </div>
      </div>

          {/* Stats triplet — synced currency carousel matching /clients */}
          <StatsTripletCarousel
            overdueByC={overdueByC}
            outstandingByC={outstandingByC}
            draftByC={draftByC}
          />

          {/* Status filter: one pill per status, kept in the URL (?status=) */}
          <nav aria-label="Filter by status" className="flex gap-2 overflow-x-auto scrollbar-hide mb-4" data-print="hide">
            {STATUS_PILLS.filter((p) => !(hideDrafts && p.value === 'draft')).map((p) => {
              const active = adv.status === p.value
              return (
                <Link
                  key={p.label}
                  href={p.value ? `/invoices?status=${p.value}` : '/invoices'}
                  aria-current={active ? 'true' : undefined}
                  className={
                    active
                      ? 'inline-flex items-center h-8 px-3 rounded-full text-sm font-semibold bg-ink text-canvas border border-ink whitespace-nowrap hover:no-underline'
                      : 'inline-flex items-center h-8 px-3 rounded-full text-sm text-ink-2 border border-line hover:text-ink hover:bg-surface-2 whitespace-nowrap hover:no-underline transition-colors'
                  }
                >
                  {p.label}
                </Link>
              )
            })}
          </nav>

          <InvoicesListSection
            key={adv.status}
            initial={{
              rows: invoices.map((inv) => {
                const first = inv.lineItems[0]
                const lineDesc = first ? first.description || first.title || '' : ''
                return {
                  id: inv.id,
                  invoiceNumber: inv.invoiceNumber,
                  status: inv.status,
                  currency: inv.currency,
                  dateIssued: inv.dateIssued.toISOString(),
                  dateDue: inv.dateDue.toISOString(),
                  description: lineDesc,
                  total: Number(inv.total),
                  amountDue: Number(inv.amountDue),
                  amountPaid: Number(inv.amountPaid),
                  paidDate: inv.payments[0]?.paymentDate.toISOString() ?? null,
                  onlinePaymentsEnabled: inv.onlinePaymentsEnabled,
                  client: inv.client,
                }
              }),
              totalCount,
              totalPages,
              perPage,
              page,
              sortBy: orderByField,
              sortDir: sortOrder === 'asc' ? 'asc' : 'desc',
              totals: listTotals,
            }}
            initialState={{
              page,
              perPage,
              search: search || '',
              sortBy: orderByField as 'dateIssued' | 'dateDue' | 'total' | 'invoiceNumber',
              sortDir: sortOrder === 'asc' ? 'asc' : 'desc',
              advanced: adv,
            }}
          />
    </div>
  )
}
