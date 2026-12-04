import { redirect } from 'next/navigation'
import prisma from '@/lib/prisma'
import { IS_DESKTOP } from '@/lib/desktop'
import SetupClient from './SetupClient'

export const dynamic = 'force-dynamic'

// On a server install, setup is done by the setup script and this page is closed.
// The desktop edition shows it once, on first launch, before any user exists.
export default async function SetupPage() {
  if (!IS_DESKTOP) redirect('/login')
  if ((await prisma.user.count()) > 0) redirect('/login')
  return <SetupClient />
}
