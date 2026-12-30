'use client'

import { useEffect, useRef, useState } from 'react'
import DateRangeField from '@/components/ui/DateRangeField'
import MultiSelectCombobox from '@/components/ui/MultiSelectCombobox'

export interface AdvancedPaymentFilters {
  clientId: string
  paymentMethod: string
  source: string
  dateFrom: string
  dateTo: string
  amountMin: string
  amountMax: string
  currency: string
  keyword: string
}

export const emptyAdvancedPaymentFilters: AdvancedPaymentFilters = {
  clientId: '',
  paymentMethod: '',
  source: '',
  dateFrom: '',
  dateTo: '',
  amountMin: '',
  amountMax: '',
  currency: '',
  keyword: '',
}

export function countActiveAdvancedPaymentFilters(
  f: AdvancedPaymentFilters
): number {
  return (Object.keys(f) as (keyof AdvancedPaymentFilters)[]).reduce(
    (acc, k) => (f[k] ? acc + 1 : acc),
    0
  )
}

interface ClientOption {
  id: string
  firstName: string
  lastName: string
  organization: string
}

interface Props {
  filters: AdvancedPaymentFilters
  onApply: (f: AdvancedPaymentFilters) => void
}

// Canonical payment method strings as written by the invoice/payment modals
// (see InvoiceActions.tsx and PaymentRow.tsx). Stripe webhook writes
// "Credit Card" which matches the Credit Card option here.
const PAYMENT_METHOD_OPTIONS = [
  { value: '', label: 'All methods' },
  { value: 'Bank Transfer', label: 'Bank Transfer' },
  { value: 'Cheque', label: 'Cheque' },
  { value: 'Cash', label: 'Cash' },
  { value: 'Credit Card', label: 'Credit Card' },
  { value: 'Interac E-Transfer', label: 'Interac E-Transfer' },
  { value: 'Other', label: 'Other' },
]

const SOURCE_OPTIONS = [
  { value: '', label: 'All sources' },
  { value: 'manual', label: 'Manual' },
  { value: 'stripe', label: 'Stripe' },
]

const CURRENCY_OPTIONS = [
  { value: '', label: 'All currencies' },
  { value: 'CAD', label: 'CAD' },
  { value: 'USD', label: 'USD' },
  { value: 'EUR', label: 'EUR' },
  { value: 'GBP', label: 'GBP' },
  { value: 'AUD', label: 'AUD' },
  { value: 'JPY', label: 'JPY' },
]

export default function AdvancedPaymentSearchPanel({
  filters,
  onApply,
}: Props) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)

  const [clientId, setClientId] = useState(filters.clientId)
  const [paymentMethod, setPaymentMethod] = useState(filters.paymentMethod)
  const [source, setSource] = useState(filters.source)
  const [dateFrom, setDateFrom] = useState(filters.dateFrom)
  const [dateTo, setDateTo] = useState(filters.dateTo)
  const [amountMin, setAmountMin] = useState(filters.amountMin)
  const [amountMax, setAmountMax] = useState(filters.amountMax)
  const [currency, setCurrency] = useState(filters.currency)
  const [keyword, setKeyword] = useState(filters.keyword)
  const [clients, setClients] = useState<ClientOption[]>([])

  const activeCount = countActiveAdvancedPaymentFilters(filters)

  useEffect(() => {
    let cancelled = false
    fetch('/api/clients?limit=500')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        const list: ClientOption[] = (data.data || []).map((c: ClientOption) => ({
          id: c.id,
          firstName: c.firstName,
          lastName: c.lastName,
          organization: c.organization,
        }))
        list.sort((a, b) => {
          const aLabel = a.organization || `${a.firstName} ${a.lastName}`.trim()
          const bLabel = b.organization || `${b.firstName} ${b.lastName}`.trim()
          return aLabel.localeCompare(bLabel)
        })
        setClients(list)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (open) {
      setClientId(filters.clientId)
      setPaymentMethod(filters.paymentMethod)
      setSource(filters.source)
      setDateFrom(filters.dateFrom)
      setDateTo(filters.dateTo)
      setAmountMin(filters.amountMin)
      setAmountMax(filters.amountMax)
      setCurrency(filters.currency)
      setKeyword(filters.keyword)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  function apply() {
    onApply({
      clientId,
      paymentMethod,
      source,
      dateFrom,
      dateTo,
      amountMin,
      amountMax,
      currency,
      keyword,
    })
    setOpen(false)
  }

  function resetAll() {
    setClientId('')
    setPaymentMethod('')
    setSource('')
    setDateFrom('')
    setDateTo('')
    setAmountMin('')
    setAmountMax('')
    setCurrency('')
    setKeyword('')
  }

  return (
    <div ref={wrapperRef} className="relative" data-print="hide">
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 px-3 h-9 rounded-full border border-line bg-surface text-sm text-ink hover:border-line-strong"
      >
        <svg
          className="w-4 h-4 text-ink-2"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="4" y1="6" x2="20" y2="6" />
          <line x1="7" y1="12" x2="17" y2="12" />
          <line x1="10" y1="18" x2="14" y2="18" />
        </svg>
        Advanced Search
        {activeCount > 0 && (
          <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-white text-[11px] font-semibold">
            {activeCount}
          </span>
        )}
        <svg
          className={`w-3 h-3 text-ink-2 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M7 10l5 5 5-5z" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-[820px] bg-surface border border-line rounded-lg shadow-lg p-5 z-30">
          <div className="grid grid-cols-3 gap-4">
            {/* Not a <Field>: a wrapping <label> would forward stray clicks
                to the first pill's remove button. */}
            <div>
              <span className="block text-xs text-ink-2 mb-1">Client</span>
              <MultiSelectCombobox
                ariaLabel="Client"
                placeholder="All clients"
                emptyText="No clients match"
                options={clients.map((c) => ({
                  id: c.id,
                  label:
                    c.organization ||
                    `${c.firstName} ${c.lastName}`.trim() ||
                    'Unnamed',
                }))}
                value={clientId.split(',').filter(Boolean)}
                onChange={(ids) => setClientId(ids.join(','))}
              />
            </div>
            <Field label="Payment Method">
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={inputCls + ' bg-surface'}
              >
                {PAYMENT_METHOD_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Source">
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className={inputCls + ' bg-surface'}
              >
                {SOURCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4 mt-4">
            <Field label="Payment Date">
              <DateRangeField
                from={dateFrom}
                to={dateTo}
                onChange={(f, t) => {
                  setDateFrom(f)
                  setDateTo(t)
                }}
              />
            </Field>
            <Field label="Currency">
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className={inputCls + ' bg-surface'}
              >
                {CURRENCY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-4 mt-4">
            <Field label="Amount min">
              <input
                type="number"
                step="0.01"
                value={amountMin}
                onChange={(e) => setAmountMin(e.target.value)}
                placeholder="0.00"
                className={inputCls}
              />
            </Field>
            <Field label="Amount max">
              <input
                type="number"
                step="0.01"
                value={amountMax}
                onChange={(e) => setAmountMax(e.target.value)}
                placeholder="0.00"
                className={inputCls}
              />
            </Field>
            <Field label="Keyword">
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Notes, Stripe payment intent ID"
                className={inputCls}
              />
            </Field>
          </div>

          <div className="flex items-center justify-between mt-5">
            <button
              onClick={resetAll}
              className="text-sm text-accent-text hover:underline"
            >
              Reset all
            </button>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setOpen(false)}
                className="px-4 h-9 text-sm text-ink hover:underline"
              >
                Cancel
              </button>
              <button
                onClick={apply}
                className="px-4 h-9 rounded-md bg-accent hover:bg-accent-hover text-white text-sm font-medium"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const inputCls =
  'w-full h-9 px-3 border border-line rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent'

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="block text-xs text-ink-2 mb-1">{label}</span>
      {children}
    </label>
  )
}
