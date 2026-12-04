type Status =
  | 'paid'
  | 'overdue'
  | 'viewed'
  | 'sent'
  | 'draft'
  | 'partial'
  | 'accepted'
  | 'invoiced'
  | 'declined'
  | 'refunded'

const statusLabels: Record<Status, string> = {
  paid: 'Paid',
  overdue: 'Overdue',
  viewed: 'Viewed',
  sent: 'Sent',
  draft: 'Draft',
  partial: 'Partial',
  accepted: 'Accepted',
  invoiced: 'Invoiced',
  declined: 'Declined',
  refunded: 'Refunded',
}

const tone = {
  quiet: { bg: 'var(--surface-3)', text: 'var(--ink-2)' },
  info: { bg: 'var(--accent-soft)', text: 'var(--accent-text)' },
  ok: { bg: 'var(--ok-soft)', text: 'var(--ok)' },
  warn: { bg: 'var(--warn-soft)', text: 'var(--warn)' },
  bad: { bg: 'var(--danger-soft)', text: 'var(--danger)' },
}

const statusColors: Record<Status, { bg: string; text: string }> = {
  draft: tone.quiet,
  sent: tone.info,
  viewed: tone.warn,
  accepted: tone.info,
  invoiced: tone.ok,
  paid: tone.ok,
  overdue: tone.bad,
  partial: tone.warn,
  declined: tone.bad,
  refunded: tone.quiet,
}

function toTitleCase(s: string) {
  if (!s) return s
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
}

export default function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase() as Status
  const colors = statusColors[s] || tone.quiet
  const label = statusLabels[s] || toTitleCase(status)

  return (
    <span
      className="inline-flex items-center rounded-md text-[12px] font-semibold px-2 py-0.5"
      style={{ backgroundColor: colors.bg, color: colors.text }}
    >
      {label}
    </span>
  )
}
