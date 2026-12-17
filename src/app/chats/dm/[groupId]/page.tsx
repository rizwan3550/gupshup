'use client'
import { useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { Phone, Video, Ban, MoreVertical, Search as SearchIcon, Images, Download, Trash2, Bell, BellOff } from 'lucide-react'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { friendlyError } from '@/lib/errors'
import ChatThread, { ChatThreadHandle } from '@/components/ChatThread'
import { useLanguage } from '@/lib/i18n/LanguageContext'

export default function DmThreadPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { groupId } = useParams<{ groupId: string }>()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [otherName, setOtherName] = useState<string | null>(null)
  const [otherAvatarUrl, setOtherAvatarUrl] = useState<string | null>(null)
  const [blocked, setBlocked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)
  const [threadMuted, setThreadMuted] = useState(false)
  const [overflowOpen, setOverflowOpen] = useState(false)
  const chatRef = useRef<ChatThreadHandle>(null)

  const myId = portalUserId ?? committeeAdminId

  useEffect(() => {
    if (userLoading || !myId) { if (!userLoading) setLoading(false); return }
    (async () => {
      const { data: members } = await supabase.from('chat_group_members').select('portal_user_id, admin_user_id').eq('group_id', groupId)
      const isMine = (m: { portal_user_id: string | null; admin_user_id: string | null }) =>
        (m.portal_user_id !== null && m.portal_user_id === portalUserId) ||
        (m.admin_user_id !== null && m.admin_user_id === committeeAdminId)
      const other = (members ?? []).find((m) => !isMine(m))
      if (!other) { setDenied(true); setLoading(false); return }
      const [{ data: name }, { data: avatar }, { data: isBlocked }] = await Promise.all([
        supabase.rpc('resolve_chat_sender_name', {
          p_sender_portal_user_id: other.portal_user_id, p_sender_admin_user_id: other.admin_user_id,
        }),
        supabase.rpc('resolve_chat_sender_avatar', {
          p_portal_user_id: other.portal_user_id, p_admin_user_id: other.admin_user_id,
        }),
        supabase.rpc('chat_person_blocked_by_me', {
          p_target_portal_user_id: other.portal_user_id, p_target_admin_user_id: other.admin_user_id,
        }),
      ])
      setOtherName((name as string | null) ?? 'Unknown')
      setOtherAvatarUrl((avatar as string | null) ?? null)
      setBlocked(!!isBlocked)
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, myId, groupId])

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !myId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.needAccountDm')}</div>
  if (denied) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.dmNotAvailable')}</div>

  const startCall = async (kind: 'voice' | 'video') => {
    if (blocked) { toast.error(t('chat.unblockFirstToast', { name: otherName ?? t('blocked.unknown') })); return }
    const { data, error } = await supabase.rpc('start_call', { p_group_id: groupId, p_kind: kind })
    if (error) { toast.error(friendlyError(error)); return }
    router.push(`/calls/${data as string}`)
  }

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4 relative">
        <Link href="/" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <Link href={`/chats/dm/${groupId}/contact`} className="flex items-center gap-3 flex-1 min-w-0">
          <Avatar url={otherAvatarUrl} name={otherName} size={34} />
          <h1 className="font-bold text-gs-text truncate">{otherName}</h1>
        </Link>
        {threadMuted && <BellOff size={14} className="text-gs-text-muted" />}
        <div className="flex items-center gap-4">
          <button onClick={() => startCall('voice')} className="text-gs-text-muted hover:text-gs-text p-1" aria-label={t('chat.voiceCall')}><Phone size={20} /></button>
          <button onClick={() => startCall('video')} className="text-gs-text-muted hover:text-gs-text p-1" aria-label={t('chat.videoCall')}><Video size={20} /></button>
          <button onClick={() => setOverflowOpen((o) => !o)} className="text-gs-text-muted hover:text-gs-text cursor-pointer p-1" aria-label={t('chat.moreOptionsAria')}>
            <MoreVertical size={20} />
          </button>
        </div>
        {overflowOpen && (
          <div className="absolute z-20 top-9 end-0 bg-gs-surface border border-gs-border rounded-xl shadow-lg py-1 w-52 select-none">
            <button onClick={() => { chatRef.current?.openSearch(); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
              <SearchIcon size={15} className="text-gs-text-muted" /> {t('chat.search')}
            </button>
            <button onClick={() => { chatRef.current?.openMedia(); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
              <Images size={15} className="text-gs-text-muted" /> {t('chat.mediaMenuItem')}
            </button>
            <button onClick={() => { chatRef.current?.exportChat(); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
              <Download size={15} className="text-gs-text-muted" /> {t('chat.exportChat')}
            </button>
            <button onClick={() => { chatRef.current?.clearChat(); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-red-500 hover:bg-gs-surface-2 cursor-pointer">
              <Trash2 size={15} /> {t('chat.clearChat')}
            </button>
            <div className="h-px bg-gs-border my-1" />
            {threadMuted ? (
              <button onClick={() => { chatRef.current?.unmuteThread(); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                <Bell size={15} className="text-gs-text-muted" /> {t('chat.unmuteNotifications')}
              </button>
            ) : (
              <>
                <p className="px-3 pt-1.5 pb-0.5 text-[11px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide">{t('chat.muteNotifications')}</p>
                <button onClick={() => { chatRef.current?.muteThread('8h'); setOverflowOpen(false) }} className="w-full text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">{t('chat.duration8h')}</button>
                <button onClick={() => { chatRef.current?.muteThread('1week'); setOverflowOpen(false) }} className="w-full text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">{t('chat.duration1week')}</button>
                <button onClick={() => { chatRef.current?.muteThread('always'); setOverflowOpen(false) }} className="w-full text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">{t('chat.durationAlways')}</button>
              </>
            )}
          </div>
        )}
      </div>
      {blocked && (
        <Link href={`/chats/dm/${groupId}/contact`} className="flex items-center gap-2 bg-red-500/10 text-red-500 rounded-xl px-3 py-2 mb-3 text-[12.5px] font-sans font-semibold">
          <Ban size={14} /> {t('chat.youBlockedPerson', { name: otherName ?? t('blocked.unknown') })}
        </Link>
      )}
      <ChatThread
        ref={chatRef}
        groupId={groupId}
        groupKind="dm"
        myId={myId}
        canModerate={false}
        canPost={!blocked}
        noPostMessage={t('chat.blockedCannotSend')}
        hideOverflowTrigger
        showSenderHeader={false}
        onMutedChange={setThreadMuted}
        accentBg="bg-gs-primary"
        placeholder={t('chat.messageGeneric')}
        emptyText={t('chat.emptySayHi')}
      />
    </div>
  )
}
