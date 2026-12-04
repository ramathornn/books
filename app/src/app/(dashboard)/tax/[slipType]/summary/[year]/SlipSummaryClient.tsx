'use client'

import Link from 'next/link'
import { money2 } from '@/lib/tax/round'
import type { SlipType, SummarySlipRow, SummaryDivergence, YearComparisonRow } from '@/lib/tax/summary'
import YearNavigator from '../../../_shared/YearNavigator'
import YearOverYearPanel from '../../../_shared/YearOverYearPanel'

interface BoxCol {
  key: string
  officialNumber: string
  label: string
}

interface Props {
  type: SlipType
  taxYear: number
  boxes: BoxCol[]
  summary: {
    filer: { legalName: string; bnRz: string; address: string }
    totals: Record<string, number>
    totalRecipients: number
    hasDraft: boolean
    rows: SummarySlipRow[]
  }
  divergence: SummaryDivergence
  comparison: YearComparisonRow[]
}

const TITLES: Record<SlipType, string> = {
  T5: 'T5 Summary',
  T4A: 'T4A Summary',
}
const SUBTITLES: Record<SlipType, string> = {
  T5: 'Statement of Investment Income',
  T4A: 'Statement of Pension, Retirement, Annuity & Other Income',
}

function amount(v: number | undefined): string {
  return v !== undefined ? money2(v) : '—'
}

export default function SlipSummaryClient({
  type,
  taxYear,
  boxes,
  summary,
  divergence,
  comparison,
}: Props) {
  const lower = type.toLowerCase()

  return (
    <div>
      {/* Year navigation (shared) */}
      <div className="mb-4">
        <YearNavigator basePath={`/tax/${lower}/summary`} taxYear={taxYear} segment />
      </div>

      <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1
            className="text-[28px] sm:text-[40px] font-medium text-ink"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            {TITLES[type]} — {taxYear}
          </h1>
          <p className="text-sm text-ink-2 mt-1">
            {SUBTITLES[type]}. Live totals computed from the effective slips (latest non-cancelled
            row per slip). The stored summary is an as-filed snapshot only.
          </p>
        </div>
        <Link
          href={`/tax/${lower}/file/${taxYear}`}
          className="shrink-0 px-4 py-2 rounded-md bg-accent text-white text-sm font-medium hover:bg-accent-hover"
        >
          File {type} {taxYear} →
        </Link>
      </div>

      {/* Filer identity */}
      <div className="rounded-lg border border-line bg-surface p-4 mb-4 text-sm">
        <div className="font-medium text-ink">{summary.filer.legalName || '— legal name not set —'}</div>
        <div className="text-ink-2">{summary.filer.bnRz || '— BN / RZ not set —'}</div>
        <div className="text-ink-2">{summary.filer.address}</div>
      </div>

      {/* Draft / divergence banners */}
      {summary.hasDraft ? (
        <div className="rounded-lg border border-warn-solid bg-warn-soft p-3 mb-4 text-sm text-warn">
          One or more slips in this year are still <strong>draft</strong>. Issue all slips before filing —
          drafts are excluded from a filed return.
        </div>
      ) : null}

      {divergence.filed ? (
        divergence.diverged ? (
          <div className="rounded-lg border border-danger-line bg-danger-soft p-3 mb-4 text-sm text-danger">
            <div className="font-medium">Live totals differ from the as-filed snapshot.</div>
            <div className="mt-1">
              This year was filed
              {divergence.filedAt ? ` on ${divergence.filedAt.slice(0, 10)}` : ''}
              {divergence.craSubmissionRef ? ` (ref ${divergence.craSubmissionRef})` : ''}. The slips
              have since changed — file an <strong>amended</strong> return to update CRA.
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs">
              {Object.entries(divergence.deltas).map(([k, d]) => (
                <span key={k}>
                  {k}: {d > 0 ? '+' : ''}
                  {money2(d)}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-line-strong bg-ok-soft p-3 mb-4 text-sm text-ok">
            Filed{divergence.filedAt ? ` on ${divergence.filedAt.slice(0, 10)}` : ''}
            {divergence.craSubmissionRef ? ` (ref ${divergence.craSubmissionRef})` : ''}. Live totals
            match the as-filed snapshot.
          </div>
        )
      ) : null}

      {/* Per-recipient table */}
      <div className="rounded-lg border border-line bg-surface overflow-x-auto mb-6">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-ink-2">
              <th className="px-3 py-2 font-medium">Slip #</th>
              <th className="px-3 py-2 font-medium">Recipient</th>
              {boxes.map((b) => (
                <th key={b.key} className="px-3 py-2 font-medium text-right whitespace-nowrap" title={b.label}>
                  Box {b.officialNumber}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {summary.rows.length === 0 ? (
              <tr>
                <td colSpan={2 + boxes.length} className="px-3 py-6 text-center text-ink-2">
                  No {type} slips for {taxYear}.
                </td>
              </tr>
            ) : (
              summary.rows.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-2 text-ink">{row.slipNumber ?? '—'}</td>
                  <td className="px-3 py-2">
                    <div className="text-ink">{row.recipientName}</div>
                    <div className="text-xs text-ink-3">
                      {row.recipientIdMasked}
                      {row.status !== 'issued' && row.status !== 'filed' ? (
                        <span className="ml-2 uppercase tracking-wide">{row.status}</span>
                      ) : null}
                    </div>
                  </td>
                  {boxes.map((b) => (
                    <td key={b.key} className="px-3 py-2 text-right font-mono text-ink">
                      {amount(row.boxes[b.key])}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-line bg-surface-2 font-medium">
              <td className="px-3 py-2" />
              <td className="px-3 py-2 text-ink">
                Totals ({summary.totalRecipients} recipient{summary.totalRecipients === 1 ? '' : 's'})
              </td>
              {boxes.map((b) => (
                <td key={b.key} className="px-3 py-2 text-right font-mono text-ink">
                  {amount(summary.totals[b.key])}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Year-over-year comparison (shared) */}
      <YearOverYearPanel type={type} boxes={boxes} rows={comparison} />
    </div>
  )
}
