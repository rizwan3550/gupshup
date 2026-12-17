'use client'
import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { getIdentityKeyPair } from '@/lib/e2ee'

// Mounted once in layout.tsx, next to PushSetup. Generates (once, ever,
// per device/browser profile) this account's end-to-end-encryption
// identity keypair and publishes its public half as soon as we know who
// is logged in, rather than waiting for the first encrypted chat to
// open -- the sooner it's published, the sooner other people's clients
// can actually encrypt to this account.
export function E2eeSetup() {
  const supabase = createClient()
  const { portalUserId, committeeAdminId } = useMyIdentity()

  useEffect(() => {
    if (!portalUserId && !committeeAdminId) return
    getIdentityKeyPair(supabase).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portalUserId, committeeAdminId])

  return null
}
