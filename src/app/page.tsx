'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LogIn, Plus, MessageSquareText, UsersRound, Megaphone, X, Archive, ChevronRight } from 'lucide-react'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { DownloadAppBanner } from '@/components/DownloadAppBanner'
import { BottomNav } from '@/components/BottomNav'
import { ChatRow, type ChatRowData } from '@/components/ChatRow'
import StartDmModal from '@/components/StartDmModal'
import CreateGroupModal from '@/components/CreateGroupModal'
import { createClient } from '@/lib/supabase/client'
import { useLanguage } from '@/lib/i18n/LanguageContext'

export default function HomePage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { loading, loggedIn, portalUserId, committeeAdminId, isGroupAdmin } = useMyIdentity()
  const [chats, setChats] = useState<ChatRowData[]>([])
  const [chatsLoading, setChatsLoading] = useState(true)
  const [showMenu, setShowMenu] = useState(false)
  const [showStart, setShowStart] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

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

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  }

  if (!loggedIn) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center gap-4">
        <h1 className="text-2xl font-bold text-gs-text">{t('home.title')}</h1>
        <p className="text-gs-text-muted max-w-xs">{t('home.notLoggedInHint')}</p>
        <Link href="/login" className="flex items-center gap-2 bg-gs-primary text-white px-5 py-2.5 rounded-xl font-semibold">
          <LogIn size={16} /> {t('common.logIn')}
        </Link>
      </div>
    )
  }

  const hasIdentity = !!(portalUserId || committeeAdminId)
  const allDmAndGroupChats = chats.filter((c) => c.kind === 'dm' || c.kind === 'custom')
  const archivedChats = allDmAndGroupChats.filter((c) => c.archived)
  const dmAndGroupChats = allDmAndGroupChats.filter((c) => !c.archived)

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="px-5 pt-5 pb-3 shrink-0">
        <h1 className="text-xl font-bold text-gs-text mb-3">{t('home.title')}</h1>
        <DownloadAppBanner />
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-20">
        {!hasIdentity ? (
          <p className="text-gs-text-muted text-[14px] text-center py-10 px-4">{t('home.noChatsForAccount')}</p>
        ) : chatsLoading ? (
          <div className="py-16 flex justify-center"><LoadingDots /></div>
        ) : (
          <>
            {archivedChats.length > 0 && (
              <button onClick={() => setShowArchived((v) => !v)} className="w-full flex items-center gap-3 px-3 py-3 hover:bg-gs-surface-2 rounded-xl cursor-pointer text-start">
                <div className="w-[50px] h-[50px] rounded-full bg-gs-surface-2 flex items-center justify-center shrink-0"><Archive size={20} className="text-gs-text-muted" /></div>
                <span className="flex-1 font-sans text-[14px] font-semibold text-gs-text">{t('home.archived')} ({archivedChats.length})</span>
                <ChevronRight size={16} className={`text-gs-text-muted transition-transform ${showArchived ? 'rotate-90' : ''}`} />
              </button>
            )}
            {showArchived && archivedChats.map((c) => <ChatRow key={`${c.kind}-${c.group_id}`} chat={c} onChanged={loadChats} />)}
            {dmAndGroupChats.length === 0 && archivedChats.length === 0 ? (
              <p className="text-gs-text-muted text-[13.5px] text-center py-16 px-6">{t('home.noChatsYet')}</p>
            ) : (
              dmAndGroupChats.map((c) => <ChatRow key={`${c.kind}-${c.group_id}`} chat={c} onChanged={loadChats} />)
            )}
          </>
        )}
      </div>

      {hasIdentity && (
        <div className="fixed bottom-20 end-6 flex flex-col items-end gap-3">
          {showMenu && (
            <div className="flex flex-col gap-2 bg-gs-surface border border-gs-border rounded-2xl shadow-xl overflow-hidden mb-1">
              <button
                onClick={() => { setShowMenu(false); setShowStart(true) }}
                className="flex items-center gap-2.5 px-4 py-3 hover:bg-gs-surface-2 cursor-pointer text-start whitespace-nowrap"
              >
                <MessageSquareText size={17} className="text-gs-primary" />
                <span className="text-[14px] font-sans text-gs-text">{t('home.newMessage')}</span>
              </button>
              <button
                onClick={() => { setShowMenu(false); setShowCreate(true) }}
                className="flex items-center gap-2.5 px-4 py-3 hover:bg-gs-surface-2 cursor-pointer text-start whitespace-nowrap border-t border-gs-border"
              >
                <UsersRound size={17} className="text-gs-primary" />
                <span className="text-[14px] font-sans text-gs-text">{t('home.newGroup')}</span>
              </button>
              {isGroupAdmin && (
                <Link
                  href="/broadcast/new"
                  onClick={() => setShowMenu(false)}
                  className="flex items-center gap-2.5 px-4 py-3 hover:bg-gs-surface-2 cursor-pointer text-start whitespace-nowrap border-t border-gs-border"
                >
                  <Megaphone size={17} className="text-gs-primary" />
                  <span className="text-[14px] font-sans text-gs-text">{t('home.newBroadcast')}</span>
                </Link>
              )}
            </div>
          )}
          <button
            onClick={() => setShowMenu((v) => !v)}
            className="bg-gs-primary text-white rounded-full w-14 h-14 flex items-center justify-center shadow-xl cursor-pointer"
          >
            {showMenu ? <X size={22} /> : <Plus size={24} />}
          </button>
        </div>
      )}

      {showStart && (
        <StartDmModal
          onClose={() => setShowStart(false)}
          onStarted={(groupId) => router.push(`/chats/dm/${groupId}`)}
        />
      )}
      {showCreate && (
        <CreateGroupModal
          onClose={() => setShowCreate(false)}
          onCreated={(groupId) => router.push(`/chats/groups/${groupId}`)}
        />
      )}

      {hasIdentity && <BottomNav />}
    </div>
  )
}
