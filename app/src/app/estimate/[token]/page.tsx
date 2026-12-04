export const dynamic = 'force-dynamic'

import type { Metadata } from 'next'
import prisma from '@/lib/prisma'
import { notFound } from 'next/navigation'
import { formatCurrency, formatPlainNumber, formatDate, stripCountryFromAddress } from '@/lib/utils'
import EstimateActions from './EstimateActions'
import { getCompanySettings } from '@/lib/company'

export const metadata: Metadata = {
  title: 'Estimate',
}

function formatDateTime(date: Date): string {
  const d = new Date(date)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const yyyy = d.getFullYear()
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${mm}/${dd}/${yyyy} ${hh}:${min}`
}

export default async function PublicEstimatePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params

  const company = await getCompanySettings()

  const estimate = await prisma.estimate.findUnique({
    where: { shareToken: token },
    include: {
      client: true,
      lineItems: {
        orderBy: { sortOrder: 'asc' },
      },
      response: true,
    },
  })

  if (!estimate) {
    notFound()
  }

  const subtotal = Number(estimate.subtotal)
  const taxAmount = Number(estimate.taxTotal)
  const total = Number(estimate.total)
  const currency = estimate.currency || 'CAD'

  const uniqueTaxCodes = Array.from(
    new Set(estimate.lineItems.flatMap((li) => li.taxCodes))
  )
  const taxLabel =
    uniqueTaxCodes.length > 0
      ? `Tax (${uniqueTaxCodes
          .map((code) => {
            const [name, rate] = code.split(':')
            return rate ? `${name} ${rate}%` : name
          })
          .join(', ')})`
      : 'Tax'

  const clientName = [estimate.client.firstName, estimate.client.lastName]
    .filter(Boolean)
    .join(' ')
  const displayName = estimate.client.organization || clientName

  // Show accept/decline buttons only if not yet accepted/declined
  const showActions = !['accepted', 'declined', 'invoiced'].includes(
    estimate.status
  )

  return (
    <div className="min-h-screen bg-surface-2">
      <div className="mx-auto max-w-[800px] px-4 py-8 sm:py-12">
        {/* Status banners */}
        {estimate.status === 'accepted' && (
          <div className="mb-6 rounded-lg bg-ok-soft px-6 py-4 text-center">
            <p className="text-lg font-semibold text-ok">
              Estimate Accepted
            </p>
            {estimate.response && (
              <p className="mt-1 text-sm text-ok">
                Signed by {estimate.response.signerName} on{' '}
                {formatDateTime(estimate.response.createdAt)}
              </p>
            )}
          </div>
        )}
        {estimate.status === 'declined' && (
          <div className="mb-6 rounded-lg bg-danger-soft px-6 py-4 text-center">
            <p className="text-lg font-semibold text-danger">
              Estimate Declined
            </p>
          </div>
        )}
        {estimate.status === 'invoiced' && (
          <div className="mb-6 rounded-lg bg-accent-soft px-6 py-4 text-center">
            <p className="text-lg font-semibold text-accent-text">
              Invoiced
            </p>
          </div>
        )}

        {/* Accept/Decline buttons */}
        {showActions && <EstimateActions token={token} />}

        {/* Estimate Document — portrait card (matches invoice layout) */}
        <div className="rounded-lg bg-surface shadow-md print-invoice-page">
          <div className="p-8 sm:p-12">
            {/* Header */}
            <div className="flex flex-col justify-between gap-6 sm:flex-row">
              <div>
                <h1 className="text-3xl font-black tracking-tight text-ink">
                  {company.name.toUpperCase()}
                </h1>
              </div>
              <div className="text-right text-sm text-ink-2">
                <p className="font-semibold text-ink">{company.legalName}</p>
                {company.phone && <p>{company.phone}</p>}
                {company.addressMultiLine.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            </div>

            {/* Prepared For + Estimate Info */}
            <div className="mt-10 flex flex-col justify-between gap-8 sm:flex-row">
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-ink-2">
                  Prepared For
                </p>
                <p className="font-semibold text-ink">
                  {clientName || displayName}
                </p>
                {estimate.client.organization && clientName && (
                  <p className="text-sm text-ink-2">
                    {estimate.client.organization}
                  </p>
                )}
                {estimate.client.address && (
                  <p className="text-sm text-ink-2 whitespace-pre-line">
                    {stripCountryFromAddress(estimate.client.address)}
                  </p>
                )}
              </div>
              <div className="text-right">
                <div className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-ink-2">
                      Estimate Date
                    </p>
                    <p className="text-sm text-ink mt-1">
                      {formatDate(estimate.dateIssued)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-ink-2">
                      Estimate Number
                    </p>
                    <p className="text-sm text-ink mt-1">
                      {estimate.estimateNumber}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-ink-2">
                      Estimate Total ({currency})
                    </p>
                    <p className="text-lg font-bold text-ink mt-1">
                      {formatCurrency(total, currency)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="mt-8 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b-2 border-line">
                    <th className="pb-3 text-left font-semibold text-ink-2">
                      Description
                    </th>
                    <th className="pb-3 text-right font-semibold text-ink-2">
                      Rate
                    </th>
                    <th className="pb-3 text-right font-semibold text-ink-2">
                      Qty
                    </th>
                    <th className="pb-3 text-right font-semibold text-ink-2">
                      Line Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {estimate.lineItems.map((item) => (
                    <tr key={item.id} className="border-b border-line">
                      <td className="py-4 pr-4">
                        <div className="font-medium text-ink">{item.title}</div>
                        {item.description && (
                          <div className="text-xs text-ink-2 mt-0.5 whitespace-pre-line">
                            {item.description}
                          </div>
                        )}
                      </td>
                      <td className="py-4 text-right text-ink whitespace-nowrap align-top">
                        <div>{formatCurrency(Number(item.rate), currency)}</div>
                        {item.taxCodes.length > 0 &&
                          item.taxCodes.map((code) => (
                            <span
                              key={code}
                              className="inline-block mt-1 text-xs px-1.5 py-0.5 rounded-full bg-surface-2 text-ink-2 font-medium"
                            >
                              +{code.includes(':') ? `${code}%` : code}
                            </span>
                          ))}
                      </td>
                      <td className="py-4 text-right text-ink align-top">
                        {Number(item.quantity)}
                      </td>
                      <td className="py-4 text-right font-medium text-ink whitespace-nowrap align-top">
                        {formatCurrency(Number(item.lineTotal), currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals */}
            <div className="mt-6 flex justify-end">
              <div className="w-72 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-2">Subtotal</span>
                  <span className="text-ink">
                    {formatPlainNumber(subtotal)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-2">{taxLabel}</span>
                  <span className="text-ink">
                    {formatPlainNumber(taxAmount)}
                  </span>
                </div>
                <div className="flex justify-between border-t-2 border-ink-3 pt-2 text-lg font-bold">
                  <span className="text-ink">
                    Estimate Total ({currency})
                  </span>
                  <span className="text-ink">
                    {formatCurrency(total, currency)}
                  </span>
                </div>
              </div>
            </div>

            {/* Notes */}
            {estimate.notes && (
              <div className="mt-10 border-t border-line pt-6">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-2">
                  Notes
                </p>
                <p className="text-sm text-ink-2 whitespace-pre-line">
                  {estimate.notes}
                </p>
              </div>
            )}

            {/* Terms */}
            {estimate.terms && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-2">
                  Terms
                </p>
                <p className="text-sm text-ink-2 whitespace-pre-line">
                  {estimate.terms}
                </p>
              </div>
            )}

            {/* Signature block (shown when accepted) */}
            {estimate.status === 'accepted' && estimate.response && (
              <div className="mt-10 border-t border-line pt-6">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-2">
                  Accepted By
                </p>
                <p className="text-base font-semibold text-ink">
                  {estimate.response.signerName}
                </p>
                <p className="text-sm text-ink-2">
                  {estimate.response.signerEmail}
                </p>
                <p className="mt-1 text-xs text-ink-2">
                  Accepted on {formatDateTime(estimate.response.createdAt)}
                </p>
              </div>
            )}

            {/* Thank You */}
            <div className="mt-10 text-center">
              <p className="text-lg font-medium text-ink-2">Thank you</p>
            </div>
          </div>
        </div>

        {/* Powered by Books footer */}
        <div className="mt-8 text-center text-xs text-ink-3">
          <p>Powered by Books</p>
        </div>
      </div>
    </div>
  )
}
