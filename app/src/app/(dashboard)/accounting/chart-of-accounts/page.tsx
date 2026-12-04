export const dynamic = 'force-dynamic'

import type { Metadata } from 'next'
import Link from 'next/link'
import prisma from '@/lib/prisma'
import { formatCurrency } from '@/lib/utils'
import PrimaryButton from '@/components/ui/PrimaryButton'

export const metadata: Metadata = { title: 'Chart of Accounts' }

const TABS = [
  { value: '', label: 'All Accounts' },
  { value: 'asset', label: 'Asset' },
  { value: 'liability', label: 'Liability' },
  { value: 'equity', label: 'Equity' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
]

const CLASS_LABELS: Record<string, string> = {
  asset: 'Asset',
  liability: 'Liability',
  equity: 'Equity',
  income: 'Income',
  expense: 'Expense',
}

export default async function ChartOfAccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const params = await searchParams
  const classFilter = typeof params.class === 'string' ? params.class : ''

  const where: Record<string, unknown> = { isArchived: false }
  if (classFilter) where.accountClass = classFilter

  const accounts = await prisma.gLAccount.findMany({
    where,
    include: { parent: true },
    orderBy: [{ accountClass: 'asc' }, { accountNumber: 'asc' }],
  })

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div>
          <Link href="/accounting" className="text-xs text-accent-text hover:underline">
            Accounting
          </Link>
          <h1 className="text-[28px] sm:text-[40px] font-medium text-ink" style={{ fontFamily: 'var(--font-heading)' }}>
            Chart of Accounts
          </h1>
        </div>
        <PrimaryButton href="/accounting/chart-of-accounts/new">Add New Account</PrimaryButton>
      </div>

      <div className="border-b border-line mb-4">
        <div className="flex gap-6">
          {TABS.map((t) => (
            <Link
              key={t.value}
              href={`/accounting/chart-of-accounts${t.value ? `?class=${t.value}` : ''}`}
              className={`px-1 pb-2 text-sm font-medium border-b-2 -mb-px ${
                classFilter === t.value
                  ? 'text-ink border-accent'
                  : 'text-ink-2 border-transparent hover:text-ink'
              }`}
            >
              {t.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="bg-surface rounded-lg border border-line overflow-x-auto">
        <table className="w-full min-w-[640px]">
          <thead className="bg-surface-2">
            <tr>
              <th className="px-4 py-1 text-left text-xs font-semibold text-ink-2">
                Account / Parent Account
              </th>
              <th className="px-4 py-1 text-left text-xs font-semibold text-ink-2 w-32">
                Account Number
              </th>
              <th className="px-4 py-1 text-left text-xs font-semibold text-ink-2 w-40">
                Account Type
              </th>
              <th className="px-4 py-1 text-left text-xs font-semibold text-ink-2 w-24">
                GIFI
              </th>
              <th className="px-4 py-1 text-right text-xs font-semibold text-ink-2 w-40">
                Books Balance
              </th>
              <th className="px-4 py-1 text-right text-xs font-semibold text-ink-2 w-28">
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {accounts.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-sm text-ink-2">
                  No accounts found.
                </td>
              </tr>
            ) : (
              accounts.map((a) => (
                <tr key={a.id} className="border-t border-line hover:bg-surface-2/50">
                  <td className="px-4 py-1 text-sm">
                    <Link href={`/accounting/chart-of-accounts/${a.id}`} className="text-ink hover:text-accent-text">
                      {a.parent && <span className="pl-4">↳ </span>}
                      {a.accountName}
                    </Link>
                    {a.parent && (
                      <div className="text-xs text-ink-2 pl-4">Parent: {a.parent.accountName}</div>
                    )}
                  </td>
                  <td className="px-4 py-1 text-sm text-ink-2">{a.accountNumber}</td>
                  <td className="px-4 py-1 text-sm text-ink-2">
                    <div>{CLASS_LABELS[a.accountClass]}</div>
                    {a.accountSubclass && <div className="text-xs">{a.accountSubclass}</div>}
                  </td>
                  <td className="px-4 py-1 text-sm text-ink-2 font-mono">
                    {a.gifiCode || <span className="text-ink-3">—</span>}
                  </td>
                  <td className="px-4 py-1 text-sm text-right font-semibold text-ink">
                    {formatCurrency(Number(a.currentBalance), a.currency)}
                  </td>
                  <td className="px-4 py-1 text-sm text-right">
                    <Link
                      href={`/accounting/chart-of-accounts/${a.id}/history`}
                      className="text-xs text-accent-text hover:underline"
                    >
                      Account history
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
