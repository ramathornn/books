import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import Sidebar from '@/components/layout/Sidebar'
import Topbar from '@/components/layout/Topbar'
import { SidebarProvider } from '@/components/layout/SidebarContext'
import Toaster from '@/components/ui/Toaster'
import PasskeyEnrollPrompt from '@/components/PasskeyEnrollPrompt'
import { getCompanySettings } from '@/lib/company'
import { IS_DESKTOP } from '@/lib/desktop'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()
  if (!session?.user) {
    redirect('/login')
  }

  const company = await getCompanySettings()
  const readOnly = session.user.role === 'accountant'

  return (
    <SidebarProvider>
      <div className="min-h-screen bg-frame">
        <Sidebar companyName={company.legalName} readOnly={readOnly} />
        <div className="app-sheet lg:ml-[232px] lg:my-2 lg:mr-2 flex flex-col min-h-screen lg:min-h-[calc(100vh-16px)] bg-canvas lg:rounded-[20px] lg:border lg:border-line">
          <Topbar readOnly={readOnly} userName={session.user.name ?? ""} />
          {readOnly && (
            <div className="bg-warn-soft border-b border-warn-line px-4 sm:px-6 lg:px-8 py-2 text-center text-xs text-warn">
              Read-only accountant access — you can view everything, but changes are disabled.
            </div>
          )}
          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
            <div className="max-w-[1200px] mx-auto">{children}</div>
          </main>
        </div>
        <Toaster />
        {!IS_DESKTOP && <PasskeyEnrollPrompt />}
      </div>
    </SidebarProvider>
  )
}
