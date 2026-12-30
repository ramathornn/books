export const dynamic = 'force-dynamic'

import type { Metadata } from 'next'
import prisma from '@/lib/prisma'

export const metadata: Metadata = { title: 'Estimates' }
import { formatCurrency } from '@/lib/utils'
import EstimateListActions, {
  CreateNewEstimateDropdown,
} from '@/components/estimate/EstimateListActions'
import EstimatesListSection from './EstimatesListSection'

const PER_PAGE = 30

export default async function EstimatesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const params = await searchParams
  const page = Number(params.page) || 1
  const search = typeof params.search === 'string' ? params.search : undefined

  // Advanced filters from URL
  const adv = {
    status: typeof params.status === 'string' ? params.status : '',
    clientId: typeof params.clientId === 'string' ? params.clientId : '',
    dateIssuedFrom:
      typeof params.dateIssuedFrom === 'string' ? params.dateIssuedFrom : '',
    dateIssuedTo:
      typeof params.dateIssuedTo === 'string' ? params.dateIssuedTo : '',
    amountMin: typeof params.amountMin === 'string' ? params.amountMin : '',
    amountMax: typeof params.amountMax === 'string' ? params.amountMax : '',
    currency: typeof params.currency === 'string' ? params.currency : '',
    keyword: typeof params.keyword === 'string' ? params.keyword : '',
  }

  // Build where clause
  const andClauses: Record<string, unknown>[] = []
  if (search) {
    andClauses.push({
      OR: [
        { client: { firstName: { contains: search, mode: 'insensitive' } } },
        { client: { lastName: { contains: search, mode: 'insensitive' } } },
        { client: { organization: { contains: search, mode: 'insensitive' } } },
        { estimateNumber: { contains: search, mode: 'insensitive' } },
      ],
    })
  }

  if (adv.keyword) {
    andClauses.push({
      OR: [
        { estimateNumber: { contains: adv.keyword, mode: 'insensitive' } },
        { description: { contains: adv.keyword, mode: 'insensitive' } },
        { notes: { contains: adv.keyword, mode: 'insensitive' } },
      ],
    })
  }

  if (adv.status) andClauses.push({ status: adv.status })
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

  if (adv.amountMin || adv.amountMax) {
    const range: Record<string, number> = {}
    if (adv.amountMin) range.gte = Number(adv.amountMin)
    if (adv.amountMax) range.lte = Number(adv.amountMax)
    andClauses.push({ total: range })
  }

  const where: Record<string, unknown> =
    andClauses.length > 0 ? { AND: andClauses } : {}

  // Recently updated

  // Main list
  const totalCount = await prisma.estimate.count({ where })
  const totalPages = Math.ceil(totalCount / PER_PAGE)

  const estimates = await prisma.estimate.findMany({
    where,
    include: {
      client: true,
      lineItems: { take: 1, select: { description: true } },
    },
    orderBy: { dateIssued: 'desc' },
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
  })

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <h1 className="text-2xl font-semibold text-ink">
          Estimates
        </h1>
        <div className="flex items-center gap-3 flex-wrap" data-print="hide">
          <EstimateListActions />
          <CreateNewEstimateDropdown />
        </div>
      </div>

          <EstimatesListSection
            initial={{
              rows: estimates.map((e) => ({
                id: e.id,
                estimateNumber: e.estimateNumber,
                status: e.status,
                currency: e.currency,
                dateIssued: e.dateIssued.toISOString(),
                description: e.lineItems[0]?.description || e.description || '',
                total: Number(e.total),
                client: {
                  firstName: e.client.firstName,
                  lastName: e.client.lastName,
                  organization: e.client.organization,
                },
              })),
              totalCount,
              totalPages,
              perPage: PER_PAGE,
              page,
              sortBy: 'date',
              sortDir: 'desc',
            }}
            initialState={{
              page,
              perPage: PER_PAGE,
              search: search || '',
              sortBy: 'date',
              sortDir: 'desc',
              advanced: adv,
            }}
          />

      {/* View Archived */}
      <div className="mt-6 text-center">
        <button className="text-sm text-ink-2 hover:text-ink hover:underline">
          View Archived Estimates and Proposals
        </button>
      </div>
    </div>
  )
}
