'use client'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Settings, MoreVertical, Search as SearchIcon, Images, Download, Trash2, Bell, BellOff } from 'lucide-react'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { useClickOutside } from '@/hooks/useClickOutside'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import ChatThread, { ChatThreadHandle } from '@/components/ChatThread'
import { useLanguage } from '@/lib/i18n/LanguageContext'

export default function GroupThreadPage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { groupId } = useParams<{ groupId: string }>()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [name, setName] = useState<string | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [adminOnlyPosting, setAdminOnlyPosting] = useState(false)
  const [iAmAdmin, setIAmAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)
  const [threadMuted, setThreadMuted] = useState(false)
  const [overflowOpen, setOverflowOpen] = useState(false)
  const chatRef = useRef<ChatThreadHandle>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  useClickOutside(menuRef, () => setOverflowOpen(false), overflowOpen)

  const myId = portalUserId ?? committeeAdminId

  useEffect(() => {
    if (userLoading || !myId) { if (!userLoading) setLoading(false); return }
    (async () => {
      const [{ data, error }, { data: isAdmin }] = await Promise.all([
        supabase.from('chat_groups').select('name, avatar_url, admin_only_posting').eq('id', groupId).single(),
        supabase.rpc('chat_group_admin', { p_group_id: groupId }),
      ])
      if (error || !data) { setDenied(true); setLoading(false); return }
      setName(data.name)
      setAvatarUrl(data.avatar_url)
      setAdminOnlyPosting(data.admin_only_posting)
      setIAmAdmin(!!isAdmin)
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, myId, groupId])

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !myId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.needAccountGroups')}</div>
  if (denied) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.groupNotAvailable')}</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/" className="text-gs-text-muted hover:text-gs-text shrink-0"><BackIcon /></Link>
        <Link href={`/chats/groups/${groupId}/info`} className="flex items-center gap-3 flex-1 min-w-0">
          <Avatar url={avatarUrl} name={name} size={34} />
          <h1 className="font-bold text-gs-text truncate">{name}</h1>
        </Link>
        {threadMuted && <BellOff size={14} className="text-gs-text-muted" />}
        <div className="flex items-center gap-4 relative" ref={menuRef}>
          <Link href={`/chats/groups/${groupId}/info`} className="text-gs-text-muted hover:text-gs-text shrink-0" aria-label={t('chat.groupInfoAria')}><Settings size={19} /></Link>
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
      <ChatThread
        ref={chatRef}
        groupId={groupId}
        groupKind="custom"
        myId={myId}
        canModerate={false}
        canPost={!adminOnlyPosting || iAmAdmin}
        hideOverflowTrigger
        onMutedChange={setThreadMuted}
        accentBg="bg-gs-primary"
        placeholder={t('chat.messageGroup')}
        emptyText={t('chat.emptySayHi')}
      />
    </div>
  )
}
