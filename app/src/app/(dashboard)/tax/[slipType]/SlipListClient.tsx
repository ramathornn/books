'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { money2 } from '@/lib/tax/round'
import type { SlipType } from '@/lib/tax/descriptors/registry'
import YearNavigator from '../_shared/YearNavigator'
import SlipStatusBadge from '../_shared/SlipStatusBadge'

interface BoxCol {
  key: string
  officialNumber: string
  label: string
}

interface SlipRow {
  id: string
  slipNumber: string | null
  status: string
  reportCode: string
  amendmentSeq: number
  isEffective: boolean
  recipientName: string
  recipientIdMasked: string
  boxes: Record<string, number>
}

interface Props {
  type: SlipType
  taxYear: number
  boxes: BoxCol[]
  slips: SlipRow[]
}

/**
 * Slip list / landing for a type+year (T5 or T4A). Lists every slip row (with
 * amendments dimmed when superseded), and links to the Summary + File flows and
 * the new-slip form. Descriptor-driven box columns so it serves both types.
 */
export default function SlipListClient({ type, taxYear, boxes, slips }: Props) {
  const router = useRouter()
  const lower = type.toLowerCase()

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4">
        <YearNavigator basePath={`/tax/${lower}`} taxYear={taxYear} />
        <div className="flex items-center gap-2 text-sm">
          <Link
            href={`/tax/${lower}/summary/${taxYear}`}
            className="px-3 py-1.5 rounded-md border border-line text-ink-2 hover:bg-surface-2"
          >
            Summary
          </Link>
          <Link
            href={`/tax/${lower}/file/${taxYear}`}
            className="px-3 py-1.5 rounded-md border border-line text-ink-2 hover:bg-surface-2"
          >
            File return
          </Link>
          <Link
            href={`/tax/${lower}/new?year=${taxYear}`}
            className="px-3 py-1.5 rounded-md bg-accent text-white hover:bg-accent-hover"
          >
            New {type} slip
          </Link>
        </div>
      </div>

      {slips.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface p-10 text-center text-sm text-ink-2">
          No {type} slips for {taxYear} yet.{' '}
          <Link href={`/tax/${lower}/new?year=${taxYear}`} className="text-accent-text hover:underline">
            Create the first one
          </Link>
          .
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-ink-2">
                <th className="px-4 py-2 font-medium">Slip</th>
                <th className="px-4 py-2 font-medium">Recipient</th>
                {boxes.map((b) => (
                  <th key={b.key} className="px-4 py-2 font-medium text-right whitespace-nowrap" title={b.label}>
                    Box {b.officialNumber}
                  </th>
                ))}
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {slips.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => router.push(`/tax/${lower}/${s.id}/view`)}
                  className={`border-b border-line cursor-pointer hover:bg-surface-2 ${
                    s.isEffective ? '' : 'opacity-50'
                  }`}
                >
                  <td className="px-4 py-2 font-mono text-ink">
                    {s.slipNumber ?? 'draft'}
                    {s.amendmentSeq > 0 ? <span className="text-ink-2"> ·{s.amendmentSeq}</span> : null}
                  </td>
                  <td className="px-4 py-2">
                    <div className="text-ink">{s.recipientName}</div>
                    <div className="text-xs text-ink-3">{s.recipientIdMasked}</div>
                  </td>
                  {boxes.map((b) => (
                    <td key={b.key} className="px-4 py-2 text-right tabular-nums text-ink">
                      {s.boxes[b.key] !== undefined ? money2(s.boxes[b.key]) : '—'}
                    </td>
                  ))}
                  <td className="px-4 py-2">
                    <SlipStatusBadge status={s.status} reportCode={s.reportCode} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
