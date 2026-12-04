export const dynamic = 'force-dynamic'

import { notFound } from 'next/navigation'
import Link from 'next/link'
import prisma from '@/lib/prisma'
import { formatCurrency, formatDate } from '@/lib/utils'
import BillPayClient from './BillPayClient'

export default async function BillDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const bill = await prisma.bill.findUnique({
    where: { id },
    include: { vendor: true, lines: true, payments: { orderBy: { paymentDate: 'desc' } } },
  })
  if (!bill) return notFound()

  const bankAccounts = await prisma.bankAccount.findMany({
    where: { isArchived: false },
    include: { glAccount: true },
    orderBy: [{ sortOrder: 'asc' }],
  })

  return (
    <div>
      <div className="text-sm mb-2">
        <Link href="/bills" className="text-accent-text hover:underline">← Bills</Link>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-6">
        <div>
          <h1
            className="text-[28px] sm:text-[40px] font-medium text-ink"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            Bill {bill.billNumber}
          </h1>
          <p className="text-sm text-ink-2 mt-1">
            {bill.vendor?.name || '—'} · {formatDate(bill.billDate)} · due {formatDate(bill.dueDate)}
          </p>
        </div>
        <div className="text-right flex items-end gap-3">
          {(bill.status === 'draft' || bill.status === 'open') && (
            <Link
              href={`/bills/${bill.id}/edit`}
              className="px-4 py-2 text-sm font-medium text-ink bg-surface border border-line rounded-md hover:bg-surface-2"
            >
              Edit
            </Link>
          )}
          <div>
            <div className="text-xs text-ink-2 uppercase">Amount due</div>
            <div className="text-2xl font-semibold text-ink">
              {formatCurrency(Number(bill.amountDue), bill.currency, { includeCode: false })}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-4">
          <div className="bg-surface rounded-lg border border-line overflow-hidden">
            <div className="px-4 py-3 border-b border-line">
              <h2 className="text-sm font-semibold text-ink">Lines</h2>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-surface-2">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-ink-2">Description</th>
                  <th className="px-3 py-2 text-right text-xs font-semibold text-ink-2">Amount</th>
                  <th className="px-3 py-2 text-right text-xs font-semibold text-ink-2">Tax</th>
                </tr>
              </thead>
              <tbody>
                {bill.lines.map((l) => (
                  <tr key={l.id} className="border-t border-line">
                    <td className="px-3 py-2 text-ink">{l.description || '(no description)'}</td>
                    <td className="px-3 py-2 text-right font-mono">{formatCurrency(Number(l.amount), bill.currency, { includeCode: false })}</td>
                    <td className="px-3 py-2 text-right font-mono">{formatCurrency(Number(l.taxAmount), bill.currency, { includeCode: false })}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-ink bg-surface-2">
                  <td className="px-3 py-2 text-right text-xs font-semibold text-ink-2">Total</td>
                  <td colSpan={2} className="px-3 py-2 text-right font-mono font-semibold text-ink">
                    {formatCurrency(Number(bill.total), bill.currency, { includeCode: false })}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {bill.payments.length > 0 && (
            <div className="bg-surface rounded-lg border border-line overflow-hidden">
              <div className="px-4 py-3 border-b border-line">
                <h2 className="text-sm font-semibold text-ink">Payments</h2>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-surface-2">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-ink-2">Date</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-ink-2">Method</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-ink-2">Reference</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-ink-2">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {bill.payments.map((p) => (
                    <tr key={p.id} className="border-t border-line">
                      <td className="px-3 py-2 text-ink">{formatDate(p.paymentDate)}</td>
                      <td className="px-3 py-2 text-ink">{p.paymentMethod}</td>
                      <td className="px-3 py-2 text-xs text-ink-2">{p.reference || '—'}</td>
                      <td className="px-3 py-2 text-right font-mono text-ink">
                        {formatCurrency(Number(p.amount), bill.currency, { includeCode: false })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {bill.notes && (
            <div className="bg-surface rounded-lg border border-line p-4">
              <h3 className="text-xs font-semibold text-ink-2 uppercase mb-2">Notes</h3>
              <p className="text-sm text-ink whitespace-pre-wrap">{bill.notes}</p>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="bg-surface rounded-lg border border-line p-4">
            <h3 className="text-sm font-semibold text-ink mb-2">Status</h3>
            <div className="text-sm space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-ink-2">Total</span>
                <span className="font-mono">{formatCurrency(Number(bill.total), bill.currency, { includeCode: false })}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-2">Paid</span>
                <span className="font-mono">{formatCurrency(Number(bill.amountPaid), bill.currency, { includeCode: false })}</span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-line">
                <span className="font-semibold text-ink">Outstanding</span>
                <span className="font-mono font-semibold">{formatCurrency(Number(bill.amountDue), bill.currency, { includeCode: false })}</span>
              </div>
            </div>
          </div>

          {bill.status !== 'paid' && bill.status !== 'void' && Number(bill.amountDue) > 0 && (
            <BillPayClient
              billId={bill.id}
              billNumber={bill.billNumber}
              currency={bill.currency}
              amountDue={Number(bill.amountDue)}
              bankAccounts={bankAccounts.map((b) => ({
                id: b.glAccountId,
                label: `${b.glAccount.accountNumber} ${b.glAccount.accountName}`,
                currency: b.glAccount.currency,
              }))}
            />
          )}
        </div>
      </div>
    </div>
  )
}
