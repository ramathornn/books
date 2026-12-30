'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'

export interface MultiSelectOption {
  id: string
  label: string
}

interface Props {
  options: MultiSelectOption[]
  value: string[]
  onChange: (ids: string[]) => void
  /** Shown in the text box when nothing is selected. */
  placeholder?: string
  /** Shown in the list when the typed text matches nothing. */
  emptyText?: string
  ariaLabel?: string
}

/**
 * Type-to-filter multi-select. Selections sit in the box as pills, each with
 * its own remove button, and one button clears them all.
 */
export default function MultiSelectCombobox({
  options,
  value,
  onChange,
  placeholder = 'Search…',
  emptyText = 'No matches',
  ariaLabel,
}: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const listId = useId()

  const selected = useMemo(() => new Set(value), [value])
  const byId = useMemo(
    () => new Map(options.map((o) => [o.id, o])),
    [options]
  )
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.label.toLowerCase().includes(q))
  }, [options, query])

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  // Keep the keyboard-highlighted row in view
  useEffect(() => {
    if (!open) return
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function toggle(id: string) {
    onChange(selected.has(id) ? value.filter((v) => v !== id) : [...value, id])
    setQuery('')
    inputRef.current?.focus()
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) return setOpen(true)
      setActive((i) => Math.min(i + 1, filtered.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (open && filtered[active]) toggle(filtered[active].id)
    } else if (e.key === 'Escape') {
      if (open) {
        e.stopPropagation()
        setOpen(false)
        setQuery('')
      }
    } else if (e.key === 'Backspace' && !query && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <div
        onMouseDown={(e) => {
          // Clicking anywhere in the box (not on a pill button) focuses the input
          if ((e.target as HTMLElement).closest('button')) return
          e.preventDefault()
          inputRef.current?.focus()
          setOpen(true)
        }}
        className={`flex items-start gap-1 min-h-9 pl-1.5 pr-1 py-[3px] border rounded-md bg-surface cursor-text transition-colors ${
          open
            ? 'border-accent ring-1 ring-accent'
            : 'border-line hover:border-line-strong'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1 flex-1 min-w-0">
          {value.map((id) => (
            <span
              key={id}
              className="inline-flex items-center gap-0.5 max-w-full h-[26px] pl-2.5 pr-1 rounded-full bg-accent-soft border border-accent-line text-accent-text text-[13px] leading-none"
            >
              <span className="truncate">{byId.get(id)?.label ?? '…'}</span>
              <button
                type="button"
                onClick={() => toggle(id)}
                aria-label={`Remove ${byId.get(id)?.label ?? 'selection'}`}
                className="shrink-0 w-[18px] h-[18px] inline-flex items-center justify-center rounded-full opacity-70 hover:opacity-100 hover:bg-accent hover:text-white transition-colors"
              >
                <XIcon className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={value.length === 0 ? placeholder : ''}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-label={ariaLabel}
            autoComplete="off"
            className="flex-1 min-w-[80px] h-[26px] px-1.5 bg-transparent text-sm text-ink placeholder:text-ink-3 focus:outline-none"
          />
        </div>
        <div className="flex items-center h-[26px] shrink-0">
          {value.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onChange([])
                setQuery('')
                inputRef.current?.focus()
              }}
              aria-label="Clear all"
              title="Clear all"
              className="w-6 h-6 inline-flex items-center justify-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink"
            >
              <XIcon className="w-3 h-3" />
            </button>
          )}
          <svg
            className={`w-4 h-4 mx-0.5 text-ink-2 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-lg border border-line bg-surface shadow-lg overflow-hidden">
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-multiselectable
            className="max-h-64 overflow-y-auto p-1"
          >
            {filtered.length === 0 && (
              <li className="px-3 py-6 text-center text-sm text-ink-2">
                {emptyText}
              </li>
            )}
            {filtered.map((o, i) => {
              const isSelected = selected.has(o.id)
              return (
                <li
                  key={o.id}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    toggle(o.id)
                  }}
                  className={`flex items-center gap-2.5 px-2.5 h-9 rounded-md text-sm cursor-pointer ${
                    i === active ? 'bg-surface-2' : ''
                  } ${isSelected ? 'text-ink font-medium' : 'text-ink'}`}
                >
                  <span
                    className={`shrink-0 w-4 h-4 inline-flex items-center justify-center rounded border transition-colors ${
                      isSelected
                        ? 'bg-accent border-accent text-white'
                        : 'border-line-strong bg-surface'
                    }`}
                  >
                    {isSelected && (
                      <svg
                        className="w-3 h-3"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M5 12l5 5 9-10" />
                      </svg>
                    )}
                  </span>
                  <span className="truncate">{o.label}</span>
                </li>
              )
            })}
          </ul>
          {value.length > 0 && (
            <div className="flex items-center justify-between px-3 h-9 border-t border-line text-xs text-ink-2">
              <span>{value.length} selected</span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChange([])}
                className="text-accent-text hover:underline"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      aria-hidden
    >
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  )
}
