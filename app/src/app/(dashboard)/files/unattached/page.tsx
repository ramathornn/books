export const dynamic = 'force-dynamic'

import type { Metadata } from 'next'
import Link from 'next/link'
import prisma from '@/lib/prisma'
import { formatDate } from '@/lib/utils'

export const metadata: Metadata = { title: 'Unattached Files' }

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/**
 * Files that are tied to no Expense (expenseId null) and referenced by no
 * Attachment — leftover/orphan uploads the Files manager otherwise can't surface.
 */
export default async function UnattachedFilesPage() {
  const [files, attachments] = await Promise.all([
    prisma.storedFile.findMany({
      where: { expenseId: null },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
        storagePath: true,
        folder: { select: { name: true } },
      },
    }),
    prisma.attachment.findMany({ select: { storagePath: true } }),
  ])
  const referenced = new Set(attachments.map((a) => a.storagePath))
  const unattached = files.filter((f) => !referenced.has(f.storagePath))

  return (
    <div>
      <div className="mb-6">
        <Link href="/files" className="text-xs text-accent-text hover:underline">
          Files
        </Link>
        <h1 className="text-[40px] font-medium text-ink" style={{ fontFamily: 'var(--font-heading)' }}>
          Unattached Files
        </h1>
        <p className="text-sm text-ink-2 mt-1">
          Files linked to no expense and referenced by no transaction attachment.
        </p>
      </div>

      <div className="bg-surface rounded-lg border border-line overflow-x-auto">
        <table className="w-full min-w-[560px]">
          <thead className="bg-surface-2">
            <tr>
              <th className="px-4 py-1 text-left text-xs font-semibold text-ink-2">Name</th>
              <th className="px-4 py-1 text-left text-xs font-semibold text-ink-2">Folder</th>
              <th className="px-4 py-1 text-right text-xs font-semibold text-ink-2">Size</th>
              <th className="px-4 py-1 text-left text-xs font-semibold text-ink-2">Added</th>
            </tr>
          </thead>
          <tbody>
            {unattached.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-12 text-center text-sm text-ink-2">
                  No unattached files.
                </td>
              </tr>
            ) : (
              unattached.map((f) => (
                <tr key={f.id} className="border-t border-line">
                  <td className="px-4 py-1 text-sm">
                    <a href={`/api/files/${f.id}/content`} className="text-accent-text hover:underline">
                      {f.name}
                    </a>
                  </td>
                  <td className="px-4 py-1 text-sm text-ink-2">{f.folder?.name || '—'}</td>
                  <td className="px-4 py-1 text-sm text-right text-ink">{fmtSize(f.sizeBytes)}</td>
                  <td className="px-4 py-1 text-sm text-ink-2">{formatDate(f.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
