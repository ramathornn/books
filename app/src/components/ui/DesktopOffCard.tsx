import { DESKTOP_OFF_NOTE } from '@/lib/desktop'

/** Stands in for a settings section the desktop edition does not offer. */
export default function DesktopOffCard({ title }: { title: string }) {
  return (
    <div className="bg-surface rounded-sm shadow-md p-6 opacity-60" aria-disabled="true">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="text-sm text-ink-2 mt-1">{DESKTOP_OFF_NOTE}</p>
    </div>
  )
}
