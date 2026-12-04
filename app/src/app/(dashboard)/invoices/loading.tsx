export default function InvoicesLoading() {
  return (
    <div className="animate-pulse">
      {/* Header skeleton */}
      <div className="flex items-center justify-between mb-6">
        <div className="h-8 w-32 bg-surface-3 rounded-md" />
        <div className="flex gap-3">
          <div className="h-9 w-24 bg-surface-3 rounded-md" />
          <div className="h-9 w-28 bg-surface-3 rounded-md" />
          <div className="h-9 w-28 bg-surface-3 rounded-md" />
        </div>
      </div>

      {/* Stats skeleton */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bg-surface rounded-sm shadow-md p-4">
            <div className="h-6 w-24 bg-surface-3 rounded-md mb-1" />
            <div className="h-4 w-16 bg-surface-3 rounded-md" />
          </div>
        ))}
      </div>

      {/* Table skeleton */}
      <div className="bg-surface rounded-sm shadow-md">
        <div className="p-4 border-b border-line">
          <div className="h-4 w-24 bg-surface-3 rounded-md" />
        </div>
        <div className="px-4 py-3 bg-surface-2 border-b border-line">
          <div className="h-4 w-full bg-surface-3 rounded-md" />
        </div>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="px-4 py-3 border-b border-line flex gap-4">
            <div className="h-4 w-32 bg-surface-3 rounded-md" />
            <div className="h-4 w-48 bg-surface-3 rounded-md flex-1" />
            <div className="h-4 w-24 bg-surface-3 rounded-md" />
            <div className="h-4 w-20 bg-surface-3 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  )
}
