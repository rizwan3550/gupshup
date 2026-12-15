'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Crown, UserPlus, UserMinus, LogOut, Trash2, Pencil, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { friendlyError } from '@/lib/errors'
import AddGroupMemberModal from '@/components/AddGroupMemberModal'

interface Member { portal_user_id: string | null; admin_user_id: string | null; name: string; is_admin: boolean; avatar_url: string | null }

export default function GroupInfoPage() {
  const supabase = createClient()
  const router = useRouter()
  const { groupId } = useParams<{ groupId: string }>()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [name, setName] = useState('')
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [busy, setBusy] = useState(false)

  const myId = portalUserId ?? committeeAdminId
  const isMine = (m: Member) => (m.portal_user_id !== null && m.portal_user_id === portalUserId) || (m.admin_user_id !== null && m.admin_user_id === committeeAdminId)
  const iAmAdmin = members.some((m) => isMine(m) && m.is_admin)

  const load = async () => {
    const [{ data: group }, { data: roster, error }] = await Promise.all([
      supabase.from('chat_groups').select('name').eq('id', groupId).single(),
      supabase.rpc('list_chat_group_members', { p_group_id: groupId }),
    ])
    if (error || !group) { setLoading(false); return }
    setName(group.name)
    setNameDraft(group.name)
    setMembers((roster ?? []) as Member[])
    setLoading(false)
  }

  useEffect(() => {
    if (userLoading || !myId) { if (!userLoading) setLoading(false); return }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, myId, groupId])

  const saveName = async () => {
    if (busy || nameDraft.trim() === name) { setEditingName(false); return }
    setBusy(true)
    try {
      const { error } = await supabase.rpc('rename_chat_group', { p_group_id: groupId, p_name: nameDraft.trim() })
      if (error) throw error
      setName(nameDraft.trim())
      setEditingName(false)
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const removeMember = async (m: Member) => {
    if (busy || !confirm(`Remove ${m.name} from this group?`)) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('remove_chat_group_member', {
        p_group_id: groupId, p_target_portal_user_id: m.portal_user_id, p_target_admin_user_id: m.admin_user_id,
      })
      if (error) throw error
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const toggleAdmin = async (m: Member) => {
    if (busy) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('set_chat_group_admin', {
        p_group_id: groupId, p_target_portal_user_id: m.portal_user_id, p_target_admin_user_id: m.admin_user_id, p_is_admin: !m.is_admin,
      })
      if (error) throw error
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const leaveGroup = async () => {
    if (busy || !confirm('Leave this group?')) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('leave_chat_group', { p_group_id: groupId })
      if (error) throw error
      router.push('/chats/groups')
    } catch (e) {
      toast.error(friendlyError(e))
      setBusy(false)
    }
  }

  const deleteGroup = async () => {
    if (busy || !confirm('Delete this group for everyone? This cannot be undone.')) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('delete_chat_group', { p_group_id: groupId })
      if (error) throw error
      router.push('/chats/groups')
    } catch (e) {
      toast.error(friendlyError(e))
      setBusy(false)
    }
  }

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !myId) return <div className="min-h-screen flex items-center justify-center text-slate-500 px-6 text-center">You need an account to use Groups.</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4">
      <div className="flex items-center gap-3 mb-4">
        <Link href={`/chats/groups/${groupId}`} className="text-slate-500 hover:text-slate-700"><ArrowLeft size={20} /></Link>
        <h1 className="font-bold text-slate-800">Group info</h1>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 mb-4">
        {editingName ? (
          <div className="flex items-center gap-2">
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={100}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-[14px] font-sans outline-none focus:border-gs-primary"
            />
            <button onClick={saveName} disabled={busy} className="text-gs-primary cursor-pointer disabled:opacity-50"><Check size={18} /></button>
            <button onClick={() => { setEditingName(false); setNameDraft(name) }} className="text-slate-400 cursor-pointer"><X size={18} /></button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-slate-800 truncate">{name}</p>
            {iAmAdmin && (
              <button onClick={() => setEditingName(true)} className="text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"><Pencil size={16} /></button>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between mb-2 px-1">
        <p className="text-[13px] font-sans font-semibold text-slate-500">{members.length} members</p>
        {iAmAdmin && (
          <button onClick={() => setShowAdd(true)} className="flex items-center gap-1 text-[13px] font-sans font-semibold text-gs-primary cursor-pointer">
            <UserPlus size={15} /> Add
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2 mb-6">
        {members.map((m) => {
          const key = `${m.portal_user_id ?? ''}-${m.admin_user_id ?? ''}`
          const mine = isMine(m)
          return (
            <div key={key} className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar url={m.avatar_url} name={m.name} size={32} />
                <p className="font-sans text-[14px] text-slate-800 truncate">{m.name}{mine ? ' (you)' : ''}</p>
                {m.is_admin && <Crown size={14} className="text-amber-500 shrink-0" />}
              </div>
              {iAmAdmin && !mine && (
                <div className="flex items-center gap-3 shrink-0">
                  <button onClick={() => toggleAdmin(m)} disabled={busy} className="text-[11.5px] font-sans font-semibold text-slate-500 hover:text-slate-700 cursor-pointer disabled:opacity-50">
                    {m.is_admin ? 'Dismiss as admin' : 'Make admin'}
                  </button>
                  <button onClick={() => removeMember(m)} disabled={busy} className="text-red-400 hover:text-red-600 cursor-pointer disabled:opacity-50"><UserMinus size={16} /></button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="flex flex-col gap-2">
        <button onClick={leaveGroup} disabled={busy} className="flex items-center gap-2 text-[14px] font-sans font-semibold text-slate-600 px-1 py-2 cursor-pointer disabled:opacity-50">
          <LogOut size={16} /> Leave group
        </button>
        {iAmAdmin && (
          <button onClick={deleteGroup} disabled={busy} className="flex items-center gap-2 text-[14px] font-sans font-semibold text-red-500 px-1 py-2 cursor-pointer disabled:opacity-50">
            <Trash2 size={16} /> Delete group
          </button>
        )}
      </div>

      {showAdd && (
        <AddGroupMemberModal
          groupId={groupId}
          existingKeys={new Set(members.map((m) => `${m.portal_user_id !== null}-${m.portal_user_id ?? m.admin_user_id}`))}
          onClose={() => setShowAdd(false)}
          onAdded={() => { setShowAdd(false); load() }}
        />
      )}
    </div>
  )
}
