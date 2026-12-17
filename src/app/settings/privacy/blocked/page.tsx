'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { friendlyError } from '@/lib/errors'

interface BlockedPerson {
  blocked_portal_user_id: string | null
  blocked_admin_user_id: string | null
  name: string | null
  avatar_url: string | null
  blocked_at: string
}

export default function BlockedAccountsPage() {
  const supabase = createClient()
  const { loading: userLoading, loggedIn } = useMyIdentity()
  const [people, setPeople] = useState<BlockedPerson[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = () => {
    supabase.rpc('list_my_blocked_people').then(({ data }) => {
      setPeople((data ?? []) as BlockedPerson[])
      setLoading(false)
    })
  }

  useEffect(() => {
    if (userLoading || !loggedIn) { if (!userLoading) setLoading(false); return }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, loggedIn])

  const unblock = async (p: BlockedPerson) => {
    const key = p.blocked_portal_user_id ?? p.blocked_admin_user_id ?? ''
    if (busyId) return
    if (!window.confirm(`Unblock ${p.name ?? 'this person'}?`)) return
    setBusyId(key)
    try {
      const { error } = await supabase.rpc('unblock_chat_person', { p_target_portal_user_id: p.blocked_portal_user_id, p_target_admin_user_id: p.blocked_admin_user_id })
      if (error) throw error
      setPeople((cur) => cur.filter((x) => (x.blocked_portal_user_id ?? x.blocked_admin_user_id) !== key))
      toast.success(`Unblocked ${p.name ?? 'this person'}`)
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusyId(null)
    }
  }

  if (userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">You need an account to view this.</div>

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="flex items-center gap-3 px-5 pt-5 pb-3 shrink-0">
        <Link href="/settings/privacy" className="text-gs-text-muted hover:text-gs-text"><ArrowLeft size={20} /></Link>
        <h1 className="text-xl font-bold text-gs-text">Blocked accounts</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-20">
        {loading ? (
          <div className="py-16 flex justify-center"><LoadingDots /></div>
        ) : people.length === 0 ? (
          <p className="text-gs-text-muted text-[13.5px] text-center py-16 px-6">No one is blocked. Blocked people can't message or call you.</p>
        ) : (
          <div className="border-t border-gs-border">
            {people.map((p) => {
              const key = p.blocked_portal_user_id ?? p.blocked_admin_user_id ?? ''
              return (
                <div key={key} className="flex items-center gap-3 px-5 py-3">
                  <Avatar url={p.avatar_url} name={p.name} size={44} />
                  <span className="flex-1 min-w-0 text-[14px] font-sans text-gs-text truncate">{p.name ?? 'Unknown'}</span>
                  <button
                    onClick={() => unblock(p)}
                    disabled={busyId === key}
                    className="text-[13px] font-sans font-semibold text-gs-primary cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    Unblock
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
