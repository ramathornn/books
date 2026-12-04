'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { IS_DESKTOP } from '@/lib/desktop'
import { useSidebar } from './SidebarContext'
import ThemeToggle from './ThemeToggle'

export default function Topbar({ readOnly = false, userName = '' }: { readOnly?: boolean; userName?: string }) {
  const initials =
    userName
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?'
  const router = useRouter()
  const { toggle } = useSidebar()
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [menuOpen])

  // Cmd/Ctrl+K opens the search box from anywhere.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (searchQuery.trim()) {
      router.push(`/invoices?search=${encodeURIComponent(searchQuery.trim())}`)
      setSearchQuery('')
      setSearchOpen(false)
    }
  }

  return (
    <div className="sticky top-0 z-30 bg-canvas/85 backdrop-blur h-16 px-4 sm:px-8 lg:rounded-t-[20px]">
      <div className="max-w-[1200px] mx-auto h-full flex items-center gap-3">
      {/* Mobile hamburger */}
      <button
        onClick={toggle}
        aria-label="Toggle navigation"
        className="lg:hidden w-9 h-9 -ml-1 flex items-center justify-center text-ink-2 hover:text-ink rounded-md hover:bg-surface-2"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      <div className="flex-1" />
      {/* Search input */}
      {searchOpen ? (
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative">
            <svg
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-3"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search invoices..."
              autoFocus
              className="w-64 h-9 pl-8 pr-3 text-sm bg-surface border border-line-strong rounded-[10px] focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent"
              onBlur={() => {
                if (!searchQuery.trim()) {
                  setSearchOpen(false)
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchQuery('')
                  setSearchOpen(false)
                }
              }}
            />
          </div>
        </form>
      ) : (
        <button
          onClick={() => setSearchOpen(true)}
          className="h-9 w-9 sm:w-64 flex items-center justify-center sm:justify-start gap-2 sm:px-3 text-sm text-ink-2 bg-surface border border-line rounded-[10px] hover:border-line-strong transition-colors"
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <span className="hidden sm:inline flex-1 text-left">Search invoices</span>
          <kbd className="hidden sm:inline text-[11px] px-1.5 rounded-md bg-surface-2 text-ink-2 font-sans">⌘K</kbd>
        </button>
      )}

      <ThemeToggle />

      {/* User Avatar + menu */}
      <div className="relative" ref={menuRef}>
        <button
          onClick={() => setMenuOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className="w-9 h-9 rounded-full flex items-center justify-center text-accent-text text-[12px] font-semibold bg-accent-soft hover:bg-accent-line transition-colors"
        >
          {initials}
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-44 bg-surface border border-line rounded-[12px] shadow-lg py-1 z-40"
          >
            {!readOnly && (
              <>
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    router.push('/settings')
                  }}
                  className="w-full text-left px-4 py-2 text-sm text-ink hover:bg-surface-2 transition-colors"
                >
                  Settings
                </button>
                {!IS_DESKTOP && <div className="my-1 h-px bg-surface-3" />}
              </>
            )}
            {!IS_DESKTOP && (
            <button
              role="menuitem"
              onClick={() => signOut({ callbackUrl: '/login' })}
              className="w-full text-left px-4 py-2 text-sm text-danger hover:bg-danger-soft transition-colors"
            >
              Sign out
            </button>
            )}
          </div>
        )}
      </div>
      </div>
    </div>
  )
}
