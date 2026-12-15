'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, UsersRound, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import CreateGroupModal from '@/components/CreateGroupModal'

interface GroupThread {
  group_id: string
  name: string
  last_body: string | null
  last_kind: 'text' | 'image' | 'voice' | null
  last_created_at: string | null
  unread: boolean
  member_count: number
  is_admin: boolean
  avatar_url: string | null
  description: string | null
  admin_only_posting: boolean
}

function preview(t: GroupThread) {
  if (!t.last_created_at) return 'No messages yet'
  if (t.last_kind === 'image') return '📷 Photo'
  if (t.last_kind === 'voice') return '🎤 Voice message'
  return t.last_body
}

export default function GroupsPage() {
  const supabase = createClient()
  const router = useRouter()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [groups, setGroups] = useState<GroupThread[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)

  const load = async () => {
    const { data } = await supabase.rpc('list_my_groups')
    setGroups((data ?? []) as GroupThread[])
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
    return <div className="min-h-screen flex items-center justify-center text-slate-500 px-6 text-center">You need an account to use Groups.</div>
  }

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-slate-500 hover:text-slate-700"><ArrowLeft size={20} /></Link>
          <UsersRound size={18} className="text-gs-primary" />
          <h1 className="font-bold text-slate-800">Groups</h1>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="bg-gs-primary text-white rounded-full w-9 h-9 flex items-center justify-center cursor-pointer"
          title="New group"
        >
          <Plus size={18} />
        </button>
      </div>

      {groups.length === 0 ? (
        <p className="text-center text-slate-400 font-sans text-[13.5px] py-16">No groups yet — tap + to start one.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {groups.map((g) => (
            <Link
              key={g.group_id}
              href={`/chats/groups/${g.group_id}`}
              className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 hover:border-gs-primary transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar url={g.avatar_url} name={g.name} size={40} />
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{g.name}</p>
                  <p className="text-[13px] text-slate-500 truncate">{preview(g)} · {g.member_count} members</p>
                </div>
              </div>
              {g.unread && <span className="shrink-0 w-2.5 h-2.5 rounded-full bg-gs-primary" />}
            </Link>
          ))}
        </div>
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
