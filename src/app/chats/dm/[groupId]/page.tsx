'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import ChatThread from '@/components/ChatThread'

export default function DmThreadPage() {
  const supabase = createClient()
  const { groupId } = useParams<{ groupId: string }>()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [otherName, setOtherName] = useState<string | null>(null)
  const [otherAvatarUrl, setOtherAvatarUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)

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
      const [{ data: name }, { data: avatar }] = await Promise.all([
        supabase.rpc('resolve_chat_sender_name', {
          p_sender_portal_user_id: other.portal_user_id, p_sender_admin_user_id: other.admin_user_id,
        }),
        supabase.rpc('resolve_chat_sender_avatar', {
          p_portal_user_id: other.portal_user_id, p_admin_user_id: other.admin_user_id,
        }),
      ])
      setOtherName((name as string | null) ?? 'Unknown')
      setOtherAvatarUrl((avatar as string | null) ?? null)
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, myId, groupId])

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !myId) return <div className="min-h-screen flex items-center justify-center text-slate-500 px-6 text-center">You need an account to send messages.</div>
  if (denied) return <div className="min-h-screen flex items-center justify-center text-slate-500 px-6 text-center">This conversation isn't available.</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/chats/dm" className="text-slate-500 hover:text-slate-700"><ArrowLeft size={20} /></Link>
        <Avatar url={otherAvatarUrl} name={otherName} size={34} />
        <h1 className="font-bold text-slate-800">{otherName}</h1>
      </div>
      <ChatThread
        groupId={groupId}
        myId={myId}
        canModerate={false}
        accentBg="bg-gs-primary"
        placeholder="Message…"
        emptyText="No messages yet — say hi."
      />
    </div>
  )
}
