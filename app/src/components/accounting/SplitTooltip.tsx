'use client'

import { useState } from 'react'
import { formatCurrency } from '@/lib/utils'

interface SplitLine {
  accountNumber: string
  accountName: string
  amount: number
}

interface Props {
  lines: SplitLine[]
  currency: string
}

export default function SplitTooltip({ lines, currency }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <span
      className="relative inline-block cursor-help"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onClick={() => setOpen((v) => !v)}
    >
      <span className="text-accent-text underline decoration-dotted underline-offset-2">-Split-</span>
      {open && (
        <span className="absolute z-30 left-0 top-full mt-1 bg-surface border border-line rounded-md shadow-lg p-3 w-[320px] text-xs">
          <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
            <div className="font-semibold text-ink pb-1 border-b border-line">Account</div>
            <div className="font-semibold text-ink pb-1 border-b border-line text-right">Amount</div>
            {lines.map((l, i) => (
              <span key={i} className="contents">
                <span className="text-accent-text truncate">
                  {l.accountNumber} {l.accountName}
                </span>
                <span className={`font-mono text-right ${l.amount < 0 ? 'text-danger' : 'text-ink'}`}>
                  {formatCurrency(l.amount, currency, { includeCode: false })}
                </span>
              </span>
            ))}
          </div>
        </span>
      )}
    </span>
  )
}
