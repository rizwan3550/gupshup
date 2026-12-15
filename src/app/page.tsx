'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Contact, LogIn, Plus, MessageSquareText, UsersRound, X } from 'lucide-react'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { DownloadAppBanner } from '@/components/DownloadAppBanner'
import StartDmModal from '@/components/StartDmModal'
import CreateGroupModal from '@/components/CreateGroupModal'
import { createClient } from '@/lib/supabase/client'

interface ChatRow {
  group_id: string
  kind: 'general' | 'committee' | 'dm' | 'custom'
  title: string
  avatar_url: string | null
  last_body: string | null
  last_kind: 'text' | 'image' | 'voice' | null
  last_created_at: string | null
  unread: boolean
}

function preview(c: ChatRow) {
  if (!c.last_created_at) return 'No messages yet'
  if (c.last_kind === 'image') return '📷 Photo'
  if (c.last_kind === 'voice') return '🎤 Voice message'
  return c.last_body
}

function timeLabel(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  const sameYear = d.getFullYear() === now.getFullYear()
  return d.toLocaleDateString([], sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: '2-digit' })
}

function hrefFor(c: ChatRow) {
  if (c.kind === 'general') return '/chats/village'
  if (c.kind === 'committee') return '/chats/committee'
  if (c.kind === 'dm') return `/chats/dm/${c.group_id}`
  return `/chats/groups/${c.group_id}`
}

export default function HomePage() {
  const supabase = createClient()
  const router = useRouter()
  const { loading, loggedIn, portalUserId, committeeAdminId, myName, myAvatarUrl } = useMyIdentity()
  const [chats, setChats] = useState<ChatRow[]>([])
  const [chatsLoading, setChatsLoading] = useState(true)
  const [showMenu, setShowMenu] = useState(false)
  const [showStart, setShowStart] = useState(false)
  const [showCreate, setShowCreate] = useState(false)

  useEffect(() => {
    if (loading) return
    if (!portalUserId && !committeeAdminId) { setChatsLoading(false); return }
    supabase.rpc('list_my_chats').then(({ data }) => {
      setChats((data ?? []) as ChatRow[])
      setChatsLoading(false)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, portalUserId, committeeAdminId])

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  }

  if (!loggedIn) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center gap-4">
        <h1 className="text-2xl font-bold text-gs-text">GupShup</h1>
        <p className="text-gs-text-muted max-w-xs">
          Already logged into the Dhab Pari portal in this same browser? Refresh this page. Otherwise, log in below.
        </p>
        <Link href="/login" className="flex items-center gap-2 bg-gs-primary text-white px-5 py-2.5 rounded-xl font-semibold">
          <LogIn size={16} /> Log in
        </Link>
      </div>
    )
  }

  const hasIdentity = !!(portalUserId || committeeAdminId)

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="px-5 pt-5 pb-3 shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-xl font-bold text-gs-text">GupShup</h1>
          {hasIdentity && (
            <div className="flex items-center gap-4">
              <Link href="/contacts" className="text-gs-text-muted hover:text-gs-text" title="Contacts"><Contact size={21} /></Link>
              <Link href="/profile" title="My Profile">
                <Avatar url={myAvatarUrl} name={myName} size={32} />
              </Link>
            </div>
          )}
        </div>
        <DownloadAppBanner />
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-24">
        {!hasIdentity ? (
          <p className="text-gs-text-muted text-[14px] text-center py-10 px-4">No chats available for this account yet.</p>
        ) : chatsLoading ? (
          <div className="py-16 flex justify-center"><LoadingDots /></div>
        ) : chats.length === 0 ? (
          <p className="text-gs-text-muted text-[13.5px] text-center py-16 px-6">No chats yet — tap + to message someone or start a group.</p>
        ) : (
          chats.map((c) => (
            <Link
              key={`${c.kind}-${c.group_id}`}
              href={hrefFor(c)}
              className="flex items-center gap-3 px-3 py-3 hover:bg-gs-surface-2 rounded-xl transition-colors"
            >
              <Avatar url={c.avatar_url} name={c.title} size={50} />
              <div className="flex-1 min-w-0 border-b border-gs-border pb-3 -mb-3 flex flex-col gap-0.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-gs-text truncate">{c.title}</p>
                  <span className={`shrink-0 text-[11.5px] ${c.unread ? 'text-gs-primary font-semibold' : 'text-gs-text-muted'}`}>{timeLabel(c.last_created_at)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] text-gs-text-muted truncate">{preview(c)}</p>
                  {c.unread && <span className="shrink-0 w-2.5 h-2.5 rounded-full bg-gs-primary" />}
                </div>
              </div>
            </Link>
          ))
        )}
      </div>

      {hasIdentity && (
        <div className="fixed bottom-6 right-6 flex flex-col items-end gap-3">
          {showMenu && (
            <div className="flex flex-col gap-2 bg-gs-surface border border-gs-border rounded-2xl shadow-xl overflow-hidden mb-1">
              <button
                onClick={() => { setShowMenu(false); setShowStart(true) }}
                className="flex items-center gap-2.5 px-4 py-3 hover:bg-gs-surface-2 cursor-pointer text-left whitespace-nowrap"
              >
                <MessageSquareText size={17} className="text-gs-primary" />
                <span className="text-[14px] font-sans text-gs-text">New message</span>
              </button>
              <button
                onClick={() => { setShowMenu(false); setShowCreate(true) }}
                className="flex items-center gap-2.5 px-4 py-3 hover:bg-gs-surface-2 cursor-pointer text-left whitespace-nowrap border-t border-gs-border"
              >
                <UsersRound size={17} className="text-gs-primary" />
                <span className="text-[14px] font-sans text-gs-text">New group</span>
              </button>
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
    </div>
  )
}
