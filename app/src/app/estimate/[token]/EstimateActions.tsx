'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface Props {
  token: string
}

type Mode = 'idle' | 'accept-form' | 'decline-confirm'

export default function EstimateActions({ token }: Props) {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('idle')
  const [loading, setLoading] = useState(false)
  const [signerName, setSignerName] = useState('')
  const [signerEmail, setSignerEmail] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')

  async function submitResponse(status: 'accepted' | 'declined') {
    setError('')
    setLoading(true)
    try {
      const body: Record<string, string> = { token, status }
      if (status === 'accepted') {
        body.signerName = signerName.trim()
        body.signerEmail = signerEmail.trim()
      }
      const res = await fetch('/api/estimates/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        router.refresh()
      } else {
        const data = await res.json().catch(() => ({}))
        setError(data.error || 'Failed to submit your response. Please try again.')
      }
    } catch {
      setError('An error occurred. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (mode === 'idle') {
    return (
      <div className="mb-6 flex items-center justify-center gap-4">
        <button
          onClick={() => {
            setError('')
            setMode('accept-form')
          }}
          className="px-6 py-3 bg-accent hover:bg-accent-hover text-white text-sm font-semibold rounded-md shadow-sm transition-colors"
        >
          Accept Estimate
        </button>
        <button
          onClick={() => {
            setError('')
            setMode('decline-confirm')
          }}
          className="px-6 py-3 bg-surface hover:bg-surface-2 text-ink text-sm font-semibold rounded-md border border-line-strong shadow-sm transition-colors"
        >
          Decline Estimate
        </button>
      </div>
    )
  }

  if (mode === 'decline-confirm') {
    return (
      <div className="mb-6 rounded-lg bg-surface shadow-md p-6">
        <h2 className="text-lg font-semibold text-ink mb-2">
          Decline this estimate?
        </h2>
        <p className="text-sm text-ink-2 mb-4">
          The sender will be notified that you have declined this estimate.
        </p>
        {error && (
          <div className="mb-4 text-sm text-danger">{error}</div>
        )}
        <div className="flex justify-end gap-3">
          <button
            onClick={() => setMode('idle')}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-ink bg-surface border border-line-strong rounded-md hover:bg-surface-2 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={() => submitResponse('declined')}
            disabled={loading}
            className="px-4 py-2 text-sm font-semibold text-white bg-danger-solid hover:bg-danger-solid rounded-md shadow-sm transition-colors disabled:opacity-50"
          >
            {loading ? 'Submitting...' : 'Decline Estimate'}
          </button>
        </div>
      </div>
    )
  }

  // mode === 'accept-form'
  const canSubmit =
    signerName.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signerEmail.trim()) &&
    agreed &&
    !loading

  return (
    <div className="mb-6 rounded-lg bg-surface shadow-md p-6">
      <h2 className="text-lg font-semibold text-ink mb-2">
        Accept &amp; Sign Off
      </h2>
      <p className="text-sm text-ink-2 mb-4">
        Please enter your full name and email to accept this estimate. This
        will be recorded as your electronic signature.
      </p>
      <div className="space-y-4">
        <div>
          <label
            htmlFor="signer-name"
            className="block text-xs font-medium text-ink mb-1"
          >
            Full Name
          </label>
          <input
            id="signer-name"
            type="text"
            autoComplete="name"
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            className="w-full rounded-md border border-line-strong px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            placeholder="Jane Doe"
            maxLength={200}
            disabled={loading}
          />
        </div>
        <div>
          <label
            htmlFor="signer-email"
            className="block text-xs font-medium text-ink mb-1"
          >
            Email
          </label>
          <input
            id="signer-email"
            type="email"
            autoComplete="email"
            value={signerEmail}
            onChange={(e) => setSignerEmail(e.target.value)}
            className="w-full rounded-md border border-line-strong px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            placeholder="you@example.com"
            maxLength={200}
            disabled={loading}
          />
        </div>
        <label className="flex items-start gap-2 text-sm text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            disabled={loading}
            className="mt-0.5 rounded-md border-line-strong text-ok focus:ring-accent"
          />
          <span>
            I, <strong>{signerName.trim() || 'the signer named above'}</strong>,
            accept this estimate and agree to proceed.
          </span>
        </label>
        {error && (
          <div className="text-sm text-danger">{error}</div>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <button
            onClick={() => setMode('idle')}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-ink bg-surface border border-line-strong rounded-md hover:bg-surface-2 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={() => submitResponse('accepted')}
            disabled={!canSubmit}
            className="px-4 py-2 text-sm font-semibold text-white bg-accent hover:bg-accent-hover rounded-md shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Submitting...' : 'Accept Estimate'}
          </button>
        </div>
        <p className="text-xs text-ink-3">
          By accepting, you acknowledge that your name, email, IP address and
          the time of acceptance will be recorded as your electronic signature.
        </p>
      </div>
    </div>
  )
}
