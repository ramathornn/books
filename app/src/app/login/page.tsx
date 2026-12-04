import { redirect } from 'next/navigation'
import prisma from '@/lib/prisma'
import { getCompanySettings } from '@/lib/company'
import { IS_DESKTOP } from '@/lib/desktop'
import LoginClient from './LoginClient'

export const dynamic = 'force-dynamic'

export default async function LoginPage() {
  // Desktop edition: there is no sign-in screen. First launch goes to setup; after that
  // the window is given the owner's session.
  if (IS_DESKTOP) redirect((await prisma.user.count()) === 0 ? '/setup' : '/api/desktop/session')
  const company = await getCompanySettings()
  return (
    <LoginClient
      companyName={company.name}
      companyLegalName={company.legalName}
    />
  )
}
