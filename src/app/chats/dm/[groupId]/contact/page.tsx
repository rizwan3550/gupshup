'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { Bell, BellOff, Ban } from 'lucide-react'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { friendlyError } from '@/lib/errors'
import { useLanguage } from '@/lib/i18n/LanguageContext'

export default function DmContactPage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { groupId } = useParams<{ groupId: string }>()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [otherName, setOtherName] = useState<string | null>(null)
  const [otherAvatarUrl, setOtherAvatarUrl] = useState<string | null>(null)
  const [otherPortalId, setOtherPortalId] = useState<string | null>(null)
  const [otherAdminId, setOtherAdminId] = useState<string | null>(null)
  const [muted, setMuted] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)
  const [busy, setBusy] = useState(false)

  const myId = portalUserId ?? committeeAdminId

  useEffect(() => {
    if (userLoading || !myId) { if (!userLoading) setLoading(false); return }
    (async () => {
      const [{ data: members }, { data: isMuted }] = await Promise.all([
        supabase.from('chat_group_members').select('portal_user_id, admin_user_id').eq('group_id', groupId),
        supabase.rpc('chat_thread_muted_for_me', { p_group_id: groupId }),
      ])
      const isMine = (m: { portal_user_id: string | null; admin_user_id: string | null }) =>
        (m.portal_user_id !== null && m.portal_user_id === portalUserId) ||
        (m.admin_user_id !== null && m.admin_user_id === committeeAdminId)
      const other = (members ?? []).find((m) => !isMine(m))
      if (!other) { setDenied(true); setLoading(false); return }
      const [{ data: name }, { data: avatar }, { data: isBlocked }] = await Promise.all([
        supabase.rpc('resolve_chat_sender_name', { p_sender_portal_user_id: other.portal_user_id, p_sender_admin_user_id: other.admin_user_id }),
        supabase.rpc('resolve_chat_sender_avatar', { p_portal_user_id: other.portal_user_id, p_admin_user_id: other.admin_user_id }),
        supabase.rpc('chat_person_blocked_by_me', { p_target_portal_user_id: other.portal_user_id, p_target_admin_user_id: other.admin_user_id }),
      ])
      setOtherName((name as string | null) ?? 'Unknown')
      setOtherAvatarUrl((avatar as string | null) ?? null)
      setOtherPortalId(other.portal_user_id)
      setOtherAdminId(other.admin_user_id)
      setMuted(!!isMuted)
      setBlocked(!!isBlocked)
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, myId, groupId])

  const toggleMute = async () => {
    if (busy) return
    setBusy(true)
    try {
      if (muted) {
        const { error } = await supabase.rpc('unmute_chat_thread', { p_group_id: groupId })
        if (error) throw error
        setMuted(false)
      } else {
        const { error } = await supabase.rpc('mute_chat_thread', { p_group_id: groupId, p_duration: 'always' })
        if (error) throw error
        setMuted(true)
      }
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const toggleBlock = async () => {
    if (busy) return
    if (!blocked && !window.confirm(t('chat.blockConfirm', { name: otherName ?? t('blocked.unknown') }))) return
    setBusy(true)
    try {
      if (blocked) {
        const { error } = await supabase.rpc('unblock_chat_person', { p_target_portal_user_id: otherPortalId, p_target_admin_user_id: otherAdminId })
        if (error) throw error
        setBlocked(false)
        toast.success(t('chat.unblockToast', { name: otherName ?? t('blocked.unknown') }))
      } else {
        const { error } = await supabase.rpc('block_chat_person', { p_target_portal_user_id: otherPortalId, p_target_admin_user_id: otherAdminId })
        if (error) throw error
        setBlocked(true)
        toast.success(t('chat.blockToast', { name: otherName ?? t('blocked.unknown') }))
      }
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !myId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('common.needAccount')}</div>
  if (denied) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.dmNotAvailable')}</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4">
      <div className="flex items-center gap-3 mb-4">
        <Link href={`/chats/dm/${groupId}`} className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="font-bold text-gs-text">{t('chat.contactInfoTitle')}</h1>
      </div>

      <div className="flex flex-col items-center gap-2 mb-6">
        <Avatar url={otherAvatarUrl} name={otherName} size={88} />
        <p className="font-bold text-gs-text text-lg">{otherName}</p>
      </div>

      <button
        onClick={toggleMute}
        disabled={busy}
        className="w-full flex items-center justify-between gap-2 bg-gs-surface border border-gs-border rounded-2xl p-4 cursor-pointer disabled:opacity-60"
      >
        <span className="flex items-center gap-2.5 text-[13.5px] font-sans font-semibold text-gs-text">
          {muted ? <BellOff size={16} className="text-gs-text-muted" /> : <Bell size={16} className="text-gs-text-muted" />} {t('chat.muteNotifications')}
        </span>
        <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${muted ? 'bg-gs-primary' : 'bg-gs-surface-2'}`}>
          <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${muted ? 'translate-x-5' : 'translate-x-1'}`} />
        </span>
      </button>

      <button
        onClick={toggleBlock}
        disabled={busy}
        className="w-full flex items-center gap-2.5 bg-gs-surface border border-gs-border rounded-2xl p-4 mt-3 cursor-pointer disabled:opacity-60 text-[13.5px] font-sans font-semibold text-red-500"
      >
        <Ban size={16} /> {blocked ? t('chat.unblockPersonButton', { name: otherName ?? t('blocked.unknown') }) : t('chat.blockPersonButton', { name: otherName ?? t('blocked.unknown') })}
      </button>
    </div>
  )
}
