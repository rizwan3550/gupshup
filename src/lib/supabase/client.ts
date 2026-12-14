'use client'
import { createBrowserClient } from '@supabase/ssr'

// GupShup is a separate Next.js deployment on the SAME Supabase project as
// the main dhab-pari portal. The session cookie is scoped to the whole
// .dhabpari.com domain on both sides (see the matching file in the dhab-pari
// repo) so someone already logged into the portal lands here already
// signed in — no separate handoff/token exchange to build or maintain.
const SHARED_COOKIE_DOMAIN = process.env.NODE_ENV === 'production' ? '.dhabpari.com' : undefined

function makeClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    SHARED_COOKIE_DOMAIN ? { cookieOptions: { domain: SHARED_COOKIE_DOMAIN } } : undefined
  )
}

let browserClient: ReturnType<typeof makeClient> | undefined

export function createClient() {
  if (!browserClient) {
    browserClient = makeClient()
  }
  return browserClient
}
