'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'

export default function CreateNewDropdown() {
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
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="px-4 py-2 bg-accent hover:bg-accent-hover text-white text-sm font-medium rounded-md transition-colors flex items-center gap-1.5"
      >
        Create New...
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-44 bg-surface rounded-md shadow-lg border border-line py-1 z-50">
          <Link
            href="/clients/new"
            className="block px-4 py-2 text-sm text-ink hover:bg-surface-2"
            onClick={() => setOpen(false)}
          >
            New Client
          </Link>
          <Link
            href="/estimates/new"
            className="block px-4 py-2 text-sm text-ink hover:bg-surface-2"
            onClick={() => setOpen(false)}
          >
            New Estimate
          </Link>
          <Link
            href="/invoices/new"
            className="block px-4 py-2 text-sm text-ink hover:bg-surface-2"
            onClick={() => setOpen(false)}
          >
            New Invoice
          </Link>
          <Link
            href="/items?new=true"
            className="block px-4 py-2 text-sm text-ink hover:bg-surface-2"
            onClick={() => setOpen(false)}
          >
            New Item
          </Link>
        </div>
      )}
    </div>
  )
}
