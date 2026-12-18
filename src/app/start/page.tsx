'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search, UsersRound, MoreVertical, Megaphone } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/errors'
import { toast } from 'sonner'
import { Avatar } from '@/components/Avatar'
import { BackIcon } from '@/components/BackIcon'
import { LoadingDots } from '@/components/LoadingDots'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { useClickOutside } from '@/hooks/useClickOutside'
import CreateGroupModal from '@/components/CreateGroupModal'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Person { id: string; name: string; is_portal: boolean; avatar_url: string | null }

export default function StartPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { loading, loggedIn, isGroupAdmin } = useMyIdentity()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Person[]>([])
  const [starting, setStarting] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useClickOutside(menuRef, () => setShowMenu(false), showMenu)

  useEffect(() => {
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc('search_people_to_message', { p_query: query })
      setResults((data ?? []) as Person[])
    }, 150)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  const start = async (person: Person) => {
    if (starting) return
    setStarting(true)
    try {
      const { data, error } = await supabase.rpc('find_or_create_dm', {
        p_target_portal_user_id: person.is_portal ? person.id : null,
        p_target_admin_user_id: person.is_portal ? null : person.id,
      })
      if (error) throw error
      router.push(`/chats/dm/${data}`)
    } catch (e) {
      toast.error(friendlyError(e))
      setStarting(false)
    }
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return null

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="flex items-center gap-3 px-4 py-4 border-b border-gs-border shrink-0">
        <Link href="/" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="flex-1 font-bold text-gs-text">{t('start.title')}</h1>
        {isGroupAdmin && (
          <div className="relative" ref={menuRef}>
            <button onClick={() => setShowMenu((v) => !v)} className="text-gs-text-muted hover:text-gs-text cursor-pointer p-1">
              <MoreVertical size={20} />
            </button>
            {showMenu && (
              <div className="absolute end-0 top-full mt-1 bg-gs-surface border border-gs-border rounded-xl shadow-xl overflow-hidden z-10">
                <Link
                  href="/broadcast/new"
                  onClick={() => setShowMenu(false)}
                  className="flex items-center gap-2.5 px-4 py-3 hover:bg-gs-surface-2 cursor-pointer text-start whitespace-nowrap"
                >
                  <Megaphone size={16} className="text-gs-primary" />
                  <span className="text-[14px] font-sans text-gs-text">{t('home.newBroadcast')}</span>
                </Link>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        <button
          onClick={() => setShowCreate(true)}
          className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gs-surface-2 cursor-pointer text-start border-b border-gs-border"
        >
          <div className="w-10 h-10 rounded-full bg-gs-primary/10 flex items-center justify-center shrink-0">
            <UsersRound size={18} className="text-gs-primary" />
          </div>
          <span className="font-sans text-[14px] font-semibold text-gs-text">{t('home.newGroup')}</span>
        </button>

        <div className="p-3">
          <div className="flex items-center gap-2 bg-gs-surface-2 border border-gs-border rounded-xl px-3 py-2">
            <Search size={15} className="text-gs-text-muted" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('modal.searchByName')}
              className="flex-1 bg-transparent outline-none text-[14px] font-sans"
            />
          </div>
        </div>

        {results.length === 0 ? (
          <p className="text-center text-gs-text-muted font-sans text-[13px] py-6 px-4">
            {query ? t('modal.noOneFound') : t('modal.startTypingName')}
          </p>
        ) : results.map((p) => (
          <button
            key={`${p.is_portal}-${p.id}`}
            disabled={starting}
            onClick={() => start(p)}
            className="w-full flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-gs-surface-2 cursor-pointer disabled:opacity-50 text-start"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Avatar url={p.avatar_url} name={p.name} size={36} />
              <span className="font-sans text-[14px] text-gs-text truncate">{p.name}</span>
            </span>
            <span className="text-[11px] font-sans text-gs-text-muted shrink-0">{p.is_portal ? t('modal.resident') : t('modal.committee')}</span>
          </button>
        ))}
      </div>

      {showCreate && (
        <CreateGroupModal
          onClose={() => setShowCreate(false)}
          onCreated={(groupId) => router.push(`/chats/groups/${groupId}`)}
        />
      )}
    </div>
  )
}
