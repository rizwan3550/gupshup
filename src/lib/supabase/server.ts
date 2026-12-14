import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

const SHARED_COOKIE_DOMAIN = process.env.NODE_ENV === 'production' ? '.dhabpari.com' : undefined

export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, SHARED_COOKIE_DOMAIN ? { ...options, domain: SHARED_COOKIE_DOMAIN } : options)
            )
          } catch {
            // Called from Server Component — ignore
          }
        },
      },
      ...(SHARED_COOKIE_DOMAIN ? { cookieOptions: { domain: SHARED_COOKIE_DOMAIN } } : {}),
    }
  )
}
