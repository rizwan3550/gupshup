import { createClient as createSupabaseClient } from '@supabase/supabase-js'

// Service-role client for privileged, server-only operations -- never
// import this from a client component or anything shipped to the
// browser, it bypasses RLS entirely. Same Supabase project as dhab-pari
// (shared database), so this uses the same SUPABASE_SERVICE_ROLE_KEY
// value as that repo's own src/lib/supabase/admin.ts.
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}
