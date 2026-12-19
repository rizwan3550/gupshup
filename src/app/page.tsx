'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LogIn, Plus, Archive, ChevronRight } from 'lucide-react'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { DownloadAppBanner } from '@/components/DownloadAppBanner'
import { BottomNav } from '@/components/BottomNav'
import { ChatRow, type ChatRowData } from '@/components/ChatRow'
import { createClient } from '@/lib/supabase/client'
import { getIdentityKeyPair, getMyDeviceId, decryptMessageBody } from '@/lib/e2ee'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface RawChatRow extends ChatRowData {
  last_encrypted: boolean
  last_body_iv: string | null
  last_my_wrapped_key: string | null
  last_my_wrap_iv: string | null
  last_sender_public_key_jwk: JsonWebKey | null
}

interface Folder { id: string; name: string; group_ids: string[] }

export default function HomePage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { loading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [chats, setChats] = useState<ChatRowData[]>([])
  const [chatsLoading, setChatsLoading] = useState(true)
  const [showArchived, setShowArchived] = useState(false)
  const [folders, setFolders] = useState<Folder[]>([])
  const [activeFolder, setActiveFolder] = useState<'all' | 'unread' | string>('all')

  const loadChats = async () => {
    const myDeviceId = await getMyDeviceId()
    const { data } = await supabase.rpc('list_my_chats', { p_my_device_id: myDeviceId })
    const rows = (data ?? []) as RawChatRow[]
    const { privateKey } = await getIdentityKeyPair(supabase)
    const decrypted = await Promise.all(rows.map(async (r): Promise<ChatRowData> => {
      if (!r.last_encrypted || r.last_body === null) return r
      const body = await decryptMessageBody(privateKey, {
        body: r.last_body, encrypted: true, body_iv: r.last_body_iv,
        my_wrapped_key: r.last_my_wrapped_key, my_wrap_iv: r.last_my_wrap_iv, sender_public_key_jwk: r.last_sender_public_key_jwk,
      })
      return { ...r, last_body: body }
    }))
    setChats(decrypted)
    setChatsLoading(false)
  }

  const loadFolders = () => {
    supabase.rpc('list_my_chat_folders').then(({ data }) => setFolders((data ?? []) as Folder[]))
  }

  useEffect(() => {
    if (loading) return
    if (!portalUserId && !committeeAdminId) { setChatsLoading(false); return }
    loadChats()
    loadFolders()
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
  const activeFolderGroupIds = activeFolder === 'all' || activeFolder === 'unread' ? null : folders.find((f) => f.id === activeFolder)?.group_ids ?? []
  const dmAndGroupChats = allDmAndGroupChats
    .filter((c) => !c.archived)
    .filter((c) => activeFolder !== 'unread' || c.unread)
    .filter((c) => activeFolderGroupIds === null || activeFolderGroupIds.includes(c.group_id))

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="px-5 pt-5 pb-3 shrink-0">
        <h1 className="text-xl font-bold text-gs-text mb-3">{t('home.title')}</h1>
        <DownloadAppBanner />
      </div>

      {hasIdentity && !chatsLoading && (
        <div className="flex gap-2 overflow-x-auto px-5 pb-3 shrink-0 no-scrollbar">
          {([['all', t('folders.all')], ['unread', t('folders.unread')], ...folders.map((f): [string, string] => [f.id, f.name])] as [string, string][]).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setActiveFolder(id)}
              className={`shrink-0 font-sans text-[13px] font-medium px-3.5 py-1.5 rounded-full cursor-pointer ${activeFolder === id ? 'bg-gs-primary text-white' : 'bg-gs-surface-2 text-gs-text'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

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
            {showArchived && archivedChats.map((c) => <ChatRow key={`${c.kind}-${c.group_id}`} chat={c} onChanged={() => { loadChats(); loadFolders() }} />)}
            {dmAndGroupChats.length === 0 && archivedChats.length === 0 ? (
              <p className="text-gs-text-muted text-[13.5px] text-center py-16 px-6">{t('home.noChatsYet')}</p>
            ) : (
              dmAndGroupChats.map((c) => <ChatRow key={`${c.kind}-${c.group_id}`} chat={c} onChanged={() => { loadChats(); loadFolders() }} />)
            )}
          </>
        )}
      </div>

      {hasIdentity && (
        <Link
          href="/start"
          className="fixed bottom-20 end-6 bg-gs-primary text-white rounded-full w-14 h-14 flex items-center justify-center shadow-xl cursor-pointer"
        >
          <Plus size={24} />
        </Link>
      )}

      {hasIdentity && <BottomNav />}
    </div>
  )
}
