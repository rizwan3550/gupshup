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
  const [portalAvatarUrl, setPortalAvatarUrl] = useState<string | null>(null)
  const [committeeAdminId, setCommitteeAdminId] = useState<string | null>(null)
  const [committeeName, setCommitteeName] = useState<string | null>(null)
  const [committeeAvatarUrl, setCommitteeAvatarUrl] = useState<string | null>(null)
  const [isGroupAdmin, setIsGroupAdmin] = useState(false)

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      setLoggedIn(true)
      const [{ data: portal }, { data: committeeId }, { data: groupAdmin }] = await Promise.all([
        supabase.from('portal_users').select('id, full_name, avatar_url').eq('auth_user_id', user.id).maybeSingle(),
        supabase.rpc('current_committee_admin_id'),
        supabase.rpc('is_any_group_admin'),
      ])
      setIsGroupAdmin(groupAdmin === true)
      setPortalUserId(portal?.id ?? null)
      setPortalName(portal?.full_name ?? null)
      setPortalAvatarUrl(portal?.avatar_url ?? null)
      const adminId = (committeeId as string | null) ?? null
      setCommitteeAdminId(adminId)
      if (adminId) {
        const [{ data: name }, { data: avatar }] = await Promise.all([
          supabase.rpc('resolve_chat_sender_name', { p_sender_portal_user_id: null, p_sender_admin_user_id: adminId }),
          supabase.rpc('resolve_chat_sender_avatar', { p_portal_user_id: null, p_admin_user_id: adminId }),
        ])
        setCommitteeName((name as string | null) ?? null)
        setCommitteeAvatarUrl((avatar as string | null) ?? null)
      }
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    loading, loggedIn, portalUserId, portalName, portalAvatarUrl,
    committeeAdminId, committeeName, committeeAvatarUrl, isGroupAdmin,
    myName: portalName ?? committeeName,
    myAvatarUrl: portalAvatarUrl ?? committeeAvatarUrl,
  }
}
