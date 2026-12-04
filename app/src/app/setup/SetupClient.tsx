'use client'

import { useEffect, useRef, useState } from 'react'

// First launch of the Mac app: two questions, then the books are built and opened.

const BUILD_STEPS = ['Chart of accounts', 'GST tax codes', 'Bank accounts']

function initialsOf(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean)
  const picked = words.length >= 2 ? words[0][0] + words[1][0] : (words[0] || 'B').slice(0, 2)
  return picked.toUpperCase()
}

export default function SetupClient() {
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [companyName, setCompanyName] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [built, setBuilt] = useState(0)
  const [ready, setReady] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    input.current?.focus()
  }, [step])

  async function build() {
    setError('')
    setStep(2)
    setBuilt(0)
    try {
      const request = fetch('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyName, name }),
      })
      // Tick the list while the books are created, so the wait shows what is happening.
      const ticks = (async () => {
        for (let i = 1; i <= BUILD_STEPS.length; i++) {
          await new Promise((r) => setTimeout(r, 450))
          setBuilt(i)
        }
      })()
      const res = await request
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Setup could not be completed.')
      await ticks
      setReady(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup could not be completed.')
      setStep(1)
    }
  }

  function next(e: React.FormEvent) {
    e.preventDefault()
    if (step === 0 && companyName.trim()) setStep(1)
    else if (step === 1 && name.trim()) build()
  }

  const firstName = name.trim().split(/\s+/)[0] || ''
  const field =
    'w-full px-4 py-3 border border-line-strong rounded-[10px] text-lg bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent'
  const primary =
    'px-5 py-2.5 bg-accent hover:bg-accent-hover text-white text-sm font-semibold rounded-[10px] transition-colors disabled:opacity-40 disabled:cursor-not-allowed'

  return (
    <div className="min-h-screen bg-frame flex items-center justify-center p-6">
      <div className="w-full max-w-lg">
        {/* Live preview: the badge and name as they will appear in the sidebar */}
        <div className="flex items-center gap-3 mb-6 px-1 h-10">
          <span
            aria-hidden="true"
            className={`w-10 h-10 flex-shrink-0 rounded-[12px] text-white text-[14px] font-semibold flex items-center justify-center transition-colors duration-200 ${
              companyName.trim() ? 'bg-accent' : 'bg-frame-2'
            }`}
          >
            {companyName.trim() ? initialsOf(companyName) : 'B'}
          </span>
          <div className="min-w-0">
            <div className="text-frame-ink font-semibold text-[15px] leading-tight truncate">
              {companyName.trim() || 'Books'}
            </div>
            <div className="text-frame-ink-2 text-[12px] mt-0.5 truncate">
              {firstName ? `${firstName}, owner` : 'On this Mac'}
            </div>
          </div>
        </div>

        <div className="bg-surface rounded-[20px] shadow-xl p-8">
          {/* Progress */}
          <div className="flex gap-1.5 mb-7" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1} aria-label="Setup progress">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-accent' : 'bg-surface-3'}`}
              />
            ))}
          </div>

          {error && (
            <div className="mb-4 p-3 bg-danger-soft text-danger text-sm rounded-md" role="alert">
              {error}
            </div>
          )}

          {step === 0 && (
            <form onSubmit={next}>
              <label htmlFor="companyName" className="block text-2xl font-semibold text-ink tracking-tight mb-1">
                What&rsquo;s your business called?
              </label>
              <p className="text-sm text-ink-2 mb-5">It goes on your invoices. You can change it later.</p>
              <input
                ref={input}
                id="companyName"
                className={field}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                maxLength={120}
                autoComplete="organization"
              />
              <div className="flex justify-end mt-6">
                <button type="submit" className={primary} disabled={!companyName.trim()}>
                  Continue
                </button>
              </div>
            </form>
          )}

          {step === 1 && (
            <form onSubmit={next}>
              <label htmlFor="name" className="block text-2xl font-semibold text-ink tracking-tight mb-1">
                And your name?
              </label>
              <p className="text-sm text-ink-2 mb-5">No account or password. Your books stay on this Mac.</p>
              <input
                ref={input}
                id="name"
                className={field}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                autoComplete="name"
              />
              <div className="flex items-center justify-between mt-6">
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className="px-3 py-2.5 text-sm font-medium text-ink-2 hover:text-ink rounded-[10px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Back
                </button>
                <button type="submit" className={primary} disabled={!name.trim()}>
                  Create my books
                </button>
              </div>
            </form>
          )}

          {step === 2 && (
            <div>
              <h1 className="text-2xl font-semibold text-ink tracking-tight mb-5" aria-live="polite">
                {ready ? `You're set${firstName ? `, ${firstName}` : ''}.` : 'Building your books'}
              </h1>
              <ul className="space-y-3">
                {BUILD_STEPS.map((label, i) => {
                  const done = built > i
                  return (
                    <li key={label} className="flex items-center gap-3 text-sm">
                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors duration-200 ${
                          done ? 'bg-accent text-white' : 'bg-surface-3 text-transparent'
                        }`}
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      </span>
                      <span className={done ? 'text-ink' : 'text-ink-3'}>{label}</span>
                    </li>
                  )
                })}
              </ul>
              <div className="flex justify-end mt-7">
                <button
                  type="button"
                  className={primary}
                  disabled={!ready}
                  onClick={() => {
                    window.location.href = '/api/desktop/session'
                  }}
                >
                  Open Books
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
