'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

// Resolves "who is this, across however they're logged in" — a portal
// account (Village Chat) and/or a committee identity (Committee Chat),
// which can both be true for an onboarded committee member using their one
// real portal login. Reads the session the main dhab-pari portal already
// set, via the shared .dhabpari.com cookie — there is no separate GupShup
// login to build.
export function useMyIdentity() {
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [loggedIn, setLoggedIn] = useState(false)
  const [portalUserId, setPortalUserId] = useState<string | null>(null)
  const [portalName, setPortalName] = useState<string | null>(null)
  const [committeeAdminId, setCommitteeAdminId] = useState<string | null>(null)

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      setLoggedIn(true)
      const [{ data: portal }, { data: committeeId }] = await Promise.all([
        supabase.from('portal_users').select('id, full_name').eq('auth_user_id', user.id).maybeSingle(),
        supabase.rpc('current_committee_admin_id'),
      ])
      setPortalUserId(portal?.id ?? null)
      setPortalName(portal?.full_name ?? null)
      setCommitteeAdminId((committeeId as string | null) ?? null)
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { loading, loggedIn, portalUserId, portalName, committeeAdminId }
}
