'use client'

import { useState, useRef, useEffect } from 'react'

export default function ClientListActions() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="px-4 py-2 text-sm font-medium text-ink bg-surface border border-ink rounded-md hover:bg-surface-2 transition-colors inline-flex items-center gap-1"
      >
        More Actions
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-56 bg-surface border border-line rounded-lg shadow-lg z-50 py-1">
          <button
            onClick={() => setOpen(false)}
            className="w-full text-left px-4 py-2 text-sm text-ink hover:bg-surface-2"
          >
            Archive Client
          </button>
          <button
            onClick={() => setOpen(false)}
            className="w-full text-left px-4 py-2 text-sm text-danger hover:bg-danger-soft"
          >
            Delete Client
          </button>
          <div className="border-t border-line my-1" />
          <button
            onClick={() => setOpen(false)}
            className="w-full text-left px-4 py-2 text-sm text-ink hover:bg-surface-2"
          >
            Import from CSV
          </button>
          <button
            onClick={() => setOpen(false)}
            className="w-full text-left px-4 py-2 text-sm text-ink hover:bg-surface-2"
          >
            Export to CSV
          </button>
        </div>
      )}
    </div>
  )
}
