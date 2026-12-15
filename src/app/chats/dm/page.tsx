'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, MessageSquareText, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import StartDmModal from '@/components/StartDmModal'

interface DmThread {
  group_id: string
  other_name: string | null
  other_avatar_url: string | null
  last_body: string | null
  last_kind: 'text' | 'image' | 'voice' | null
  last_created_at: string | null
  unread: boolean
}

function preview(t: DmThread) {
  if (!t.last_created_at) return 'No messages yet'
  if (t.last_kind === 'image') return '📷 Photo'
  if (t.last_kind === 'voice') return '🎤 Voice message'
  return t.last_body
}

export default function DirectMessagesPage() {
  const supabase = createClient()
  const router = useRouter()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [threads, setThreads] = useState<DmThread[]>([])
  const [loading, setLoading] = useState(true)
  const [showStart, setShowStart] = useState(false)

  const load = async () => {
    const { data } = await supabase.rpc('list_my_dms')
    setThreads((data ?? []) as DmThread[])
    setLoading(false)
  }

  useEffect(() => {
    if (userLoading) return
    if (!portalUserId && !committeeAdminId) { setLoading(false); return }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, portalUserId, committeeAdminId])

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || (!portalUserId && !committeeAdminId)) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500 px-6 text-center">You need an account to send messages.</div>
  }

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-slate-500 hover:text-slate-700"><ArrowLeft size={20} /></Link>
          <MessageSquareText size={18} className="text-gs-primary" />
          <h1 className="font-bold text-slate-800">Messages</h1>
        </div>
        <button
          onClick={() => setShowStart(true)}
          className="bg-gs-primary text-white rounded-full w-9 h-9 flex items-center justify-center cursor-pointer"
          title="New message"
        >
          <Plus size={18} />
        </button>
      </div>

      {threads.length === 0 ? (
        <p className="text-center text-slate-400 font-sans text-[13.5px] py-16">No conversations yet — tap + to message someone.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {threads.map((t) => (
            <Link
              key={t.group_id}
              href={`/chats/dm/${t.group_id}`}
              className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 hover:border-gs-primary transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar url={t.other_avatar_url} name={t.other_name} size={40} />
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{t.other_name ?? 'Unknown'}</p>
                  <p className="text-[13px] text-slate-500 truncate">{preview(t)}</p>
                </div>
              </div>
              {t.unread && <span className="shrink-0 w-2.5 h-2.5 rounded-full bg-gs-primary" />}
            </Link>
          ))}
        </div>
      )}

      {showStart && (
        <StartDmModal
          onClose={() => setShowStart(false)}
          onStarted={(groupId) => router.push(`/chats/dm/${groupId}`)}
        />
      )}
    </div>
  )
}
