'use client'

interface CurrencySelectorProps {
  selected: string
  onChange: (currency: string) => void
  currencies?: string[]
}

export default function CurrencySelector({
  selected,
  onChange,
  currencies = ['CAD', 'USD', 'EUR'],
}: CurrencySelectorProps) {
  return (
    <div className="inline-flex rounded-md border border-line-strong overflow-hidden">
      {currencies.map((currency) => (
        <button
          key={currency}
          onClick={() => onChange(currency)}
          className={`px-3 py-1.5 text-xs font-medium transition-colors ${
            selected === currency
              ? 'bg-contrast text-white'
              : 'bg-surface text-ink-2 hover:bg-surface-2'
          }`}
        >
          {currency}
        </button>
      ))}
    </div>
  )
}
