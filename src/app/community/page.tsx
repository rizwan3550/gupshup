'use client'
import { useEffect, useState } from 'react'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { BottomNav } from '@/components/BottomNav'
import { ChatRow, type ChatRowData } from '@/components/ChatRow'
import { createClient } from '@/lib/supabase/client'
import { useLanguage } from '@/lib/i18n/LanguageContext'

export default function CommunityPage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { loading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [chats, setChats] = useState<ChatRowData[]>([])
  const [chatsLoading, setChatsLoading] = useState(true)

  const loadChats = () => {
    supabase.rpc('list_my_chats').then(({ data }) => {
      setChats((data ?? []) as ChatRowData[])
      setChatsLoading(false)
    })
  }

  useEffect(() => {
    if (loading) return
    if (!portalUserId && !committeeAdminId) { setChatsLoading(false); return }
    loadChats()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, portalUserId, committeeAdminId])

  if (loading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('common.needAccount')}</div>

  const hasIdentity = !!(portalUserId || committeeAdminId)
  const communityChats = chats.filter((c) => (c.kind === 'general' || c.kind === 'committee') && !c.archived)

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="px-5 pt-5 pb-3 shrink-0">
        <h1 className="text-xl font-bold text-gs-text">{t('community.title')}</h1>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-20">
        {!hasIdentity ? (
          <p className="text-gs-text-muted text-[14px] text-center py-10 px-4">{t('community.noneForAccount')}</p>
        ) : chatsLoading ? (
          <div className="py-16 flex justify-center"><LoadingDots /></div>
        ) : communityChats.length === 0 ? (
          <p className="text-gs-text-muted text-[13.5px] text-center py-16 px-6">{t('community.noneForAccount')}</p>
        ) : (
          communityChats.map((c) => <ChatRow key={`${c.kind}-${c.group_id}`} chat={c} onChanged={loadChats} />)
        )}
      </div>

      <BottomNav />
    </div>
  )
}
