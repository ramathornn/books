export default function PaymentsLoading() {
  return (
    <div className="animate-pulse">
      <div className="flex items-center justify-between mb-6">
        <div className="h-8 w-32 bg-surface-3 rounded-md" />
        <div className="h-9 w-28 bg-surface-3 rounded-md" />
      </div>
      <div className="mb-6 flex gap-6">
        <div className="h-5 w-32 bg-surface-3 rounded-md" />
        <div className="h-5 w-24 bg-surface-3 rounded-md" />
      </div>
      <div className="bg-surface rounded-sm shadow-md">
        <div className="p-4 border-b border-line">
          <div className="h-4 w-40 bg-surface-3 rounded-md" />
        </div>
        <div className="px-4 py-3 bg-surface-2 border-b border-line">
          <div className="h-4 w-full bg-surface-3 rounded-md" />
        </div>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="px-4 py-3 border-b border-line flex gap-4">
            <div className="h-4 w-32 bg-surface-3 rounded-md" />
            <div className="h-4 w-24 bg-surface-3 rounded-md" />
            <div className="h-4 w-32 bg-surface-3 rounded-md flex-1" />
            <div className="h-4 w-20 bg-surface-3 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  )
}
