'use client'

import { useState, useEffect, useRef } from 'react'

interface Option { id: string; name: string }
interface ProjectOpt extends Option { clientId: string | null; hourlyRate: number | null }
interface ServiceOpt extends Option { hourlyRate: number | null }

interface Props {
  onClose: () => void
  clients: Option[]
  projects: ProjectOpt[]
  services: ServiceOpt[]
  onSaved: () => void
}

function formatSeconds(s: number) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`
}

export default function TimerModal({ onClose, clients, projects, services, onSaved }: Props) {
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [clientId, setClientId] = useState('')
  const [projectId, setProjectId] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [description, setDescription] = useState('')
  const [isBillable, setIsBillable] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [])

  function start() {
    if (running) return
    setRunning(true)
    intervalRef.current = setInterval(() => setElapsed((e) => e + 1), 1000)
  }

  function pause() {
    setRunning(false)
    if (intervalRef.current) clearInterval(intervalRef.current)
  }

  function reset() {
    pause()
    setElapsed(0)
  }

  async function stop() {
    pause()
    if (elapsed < 1) {
      onClose()
      return
    }
    setSaving(true)
    try {
      const minutes = Math.max(1, Math.round(elapsed / 60))
      await fetch('/api/time-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: new Date().toISOString().slice(0, 10),
          durationMinutes: minutes,
          description,
          isBillable,
          isTimerBased: true,
          clientId: clientId || null,
          projectId: projectId || null,
          serviceId: serviceId || null,
        }),
      })
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  const filteredProjects = clientId ? projects.filter((p) => p.clientId === clientId) : projects

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-surface rounded-lg shadow-xl p-6 w-full max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold text-ink mb-4">
          {running ? 'Timer Running' : 'Start Timer'}
        </h3>

        <div className="text-center mb-6">
          <div
            className="text-5xl font-mono font-semibold text-ink tabular-nums"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            {formatSeconds(elapsed)}
          </div>
        </div>

        <div className="flex justify-center gap-3 mb-6">
          {!running ? (
            <button
              onClick={start}
              className="px-5 py-2 bg-accent hover:bg-accent-hover text-white text-sm font-medium rounded-md flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
              Start
            </button>
          ) : (
            <button
              onClick={pause}
              className="px-5 py-2 bg-warn-solid hover:bg-warn-solid text-white text-sm font-medium rounded-md"
            >
              Pause
            </button>
          )}
          <button
            onClick={stop}
            disabled={saving}
            className="px-5 py-2 bg-danger-solid hover:bg-danger-solid text-white text-sm font-medium rounded-md disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Stop & Save'}
          </button>
          <button
            onClick={reset}
            className="px-4 py-2 text-sm text-ink-2 hover:text-ink"
          >
            Reset
          </button>
        </div>

        <div className="space-y-3">
          <select
            value={clientId}
            onChange={(e) => { setClientId(e.target.value); setProjectId('') }}
            className="w-full px-2 py-1.5 text-sm border border-line rounded-md"
          >
            <option value="">Select client</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full px-2 py-1.5 text-sm border border-line rounded-md"
          >
            <option value="">Select project</option>
            {filteredProjects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
            className="w-full px-2 py-1.5 text-sm border border-line rounded-md"
          >
            <option value="">Select service (optional)</option>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Notes"
            className="w-full px-2 py-1.5 text-sm border border-line rounded-md"
          />
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={isBillable}
              onChange={(e) => setIsBillable(e.target.checked)}
            />
            Billable
          </label>
        </div>

        <div className="mt-6 text-right">
          <button
            onClick={onClose}
            className="text-sm text-ink-2 hover:text-ink"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
