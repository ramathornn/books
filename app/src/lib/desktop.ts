/**
 * Desktop edition switch.
 *
 * The Mac app runs Books on the user's own computer with nothing reachable from the
 * internet. Three features only make sense on a server with a public address, so the
 * desktop build turns them off: card payments, client-facing links, and email sending.
 *
 * Set at build time (NEXT_PUBLIC_BOOKS_DESKTOP=1) so server and browser code agree.
 */
export const IS_DESKTOP = process.env.NEXT_PUBLIC_BOOKS_DESKTOP === '1'

/** Shown as the tooltip / note on anything the desktop edition greys out. */
export const DESKTOP_OFF_NOTE =
  'Not available in the Mac app. This needs Books running on a server with a public address.'

/** Cookie the Mac app sets in its own window. The proxy refuses any request without it. */
export const DESKTOP_GATE_COOKIE = 'books_desktop'

/** Compares two strings without stopping at the first difference. */
export function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** Paths the desktop edition refuses outright, whoever asks. */
export function isDesktopBlockedPath(pathname: string): boolean {
  return (
    /^\/invoice\/[^/]+$/.test(pathname) || // client-facing invoice page
    /^\/estimate\/[^/]+$/.test(pathname) || // client-facing estimate page
    pathname.startsWith('/invite/') ||
    pathname.startsWith('/api/stripe/') ||
    pathname.startsWith('/api/stripe-source/') ||
    pathname.startsWith('/api/plaid/') ||
    pathname.startsWith('/api/public-invoice/') ||
    pathname.startsWith('/api/estimates/respond') ||
    pathname.startsWith('/api/users/accept-invite') ||
    pathname.startsWith('/api/users/invite') ||
    /^\/api\/invoices\/[^/]+\/(send-email|online-payments|regenerate-token)$/.test(pathname) ||
    /^\/api\/estimates\/[^/]+\/regenerate-token$/.test(pathname)
  )
}

/** The only paths the desktop edition serves without a signed-in session. */
export function isDesktopOpenPath(pathname: string): boolean {
  return (
    pathname === '/login' ||
    pathname === '/setup' ||
    pathname === '/api/setup' ||
    pathname === '/api/desktop/session' ||
    pathname === '/favicon.ico' ||
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/_next/')
  )
}
