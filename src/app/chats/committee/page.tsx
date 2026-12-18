'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Users, MoreVertical, Search as SearchIcon, Images, Download, Trash2, Bell, BellOff } from 'lucide-react'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { useClickOutside } from '@/hooks/useClickOutside'
import { LoadingDots } from '@/components/LoadingDots'
import ChatThread, { ChatThreadHandle } from '@/components/ChatThread'
import { useLanguage } from '@/lib/i18n/LanguageContext'

export default function CommitteeChatPage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { loading: userLoading, loggedIn, committeeAdminId } = useMyIdentity()
  const [groupId, setGroupId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [threadMuted, setThreadMuted] = useState(false)
  const [overflowOpen, setOverflowOpen] = useState(false)
  const chatRef = useRef<ChatThreadHandle>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  useClickOutside(menuRef, () => setOverflowOpen(false), overflowOpen)

  useEffect(() => {
    if (!committeeAdminId) { if (!userLoading) setLoading(false); return }
    supabase.from('chat_groups').select('id').eq('kind', 'committee').single().then(({ data }) => {
      setGroupId(data?.id ?? null)
      setLoading(false)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committeeAdminId, userLoading])

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !committeeAdminId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.committeeNotLinked')}</div>
  if (!groupId) return null

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4 relative" ref={menuRef}>
        <Link href="/" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <Users size={18} className="text-gs-primary" />
        <h1 className="font-bold text-gs-text flex-1 min-w-0 truncate">{t('chat.committeeChatTitle')}</h1>
        {threadMuted && <BellOff size={14} className="text-gs-text-muted" />}
        <button onClick={() => setOverflowOpen((o) => !o)} className="text-gs-text-muted hover:text-gs-text cursor-pointer p-1" aria-label={t('chat.moreOptionsAria')}>
          <MoreVertical size={20} />
        </button>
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
        groupKind="committee"
        myId={committeeAdminId}
        canModerate={false}
        hideOverflowTrigger
        onMutedChange={setThreadMuted}
        accentBg="bg-gs-primary"
        placeholder={t('chat.messageCommittee')}
        emptyText={t('chat.emptyStartConversation')}
      />
    </div>
  )
}
