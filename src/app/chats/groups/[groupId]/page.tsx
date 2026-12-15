'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Settings } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import ChatThread from '@/components/ChatThread'

export default function GroupThreadPage() {
  const supabase = createClient()
  const { groupId } = useParams<{ groupId: string }>()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [name, setName] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)

  const myId = portalUserId ?? committeeAdminId

  useEffect(() => {
    if (userLoading || !myId) { if (!userLoading) setLoading(false); return }
    (async () => {
      const { data, error } = await supabase.from('chat_groups').select('name').eq('id', groupId).single()
      if (error || !data) { setDenied(true); setLoading(false); return }
      setName(data.name)
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, myId, groupId])

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !myId) return <div className="min-h-screen flex items-center justify-center text-slate-500 px-6 text-center">You need an account to use Groups.</div>
  if (denied) return <div className="min-h-screen flex items-center justify-center text-slate-500 px-6 text-center">This group isn't available.</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/chats/groups" className="text-slate-500 hover:text-slate-700 shrink-0"><ArrowLeft size={20} /></Link>
          <h1 className="font-bold text-slate-800 truncate">{name}</h1>
        </div>
        <Link href={`/chats/groups/${groupId}/info`} className="text-slate-400 hover:text-slate-600 shrink-0"><Settings size={19} /></Link>
      </div>
      <ChatThread
        groupId={groupId}
        myId={myId}
        canModerate={false}
        accentBg="bg-gs-primary"
        placeholder="Message the group…"
        emptyText="No messages yet — say hi."
      />
    </div>
  )
}
