'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, MessageCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import ChatThread from '@/components/ChatThread'

export default function VillageChatPage() {
  const supabase = createClient()
  const { loading: userLoading, loggedIn, portalUserId } = useMyIdentity()
  const [groupId, setGroupId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!portalUserId) { if (!userLoading) setLoading(false); return }
    supabase.from('chat_groups').select('id').eq('kind', 'general').single().then(({ data }) => {
      setGroupId(data?.id ?? null)
      setLoading(false)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portalUserId, userLoading])

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !portalUserId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">You need a portal account for Village Chat.</div>
  if (!groupId) return null

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/" className="text-gs-text-muted hover:text-gs-text"><ArrowLeft size={20} /></Link>
        <MessageCircle size={18} className="text-gs-primary" />
        <h1 className="font-bold text-gs-text">Village Chat</h1>
      </div>
      <ChatThread
        groupId={groupId}
        groupKind="general"
        myId={portalUserId}
        canModerate={false}
        accentBg="bg-gs-primary"
        placeholder="Message the village…"
        emptyText="No messages yet — start the conversation."
      />
    </div>
  )
}
