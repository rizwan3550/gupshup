'use client'
import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { toast } from 'sonner'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/errors'
import { Avatar } from '@/components/Avatar'
import { useContactMatches } from '@/hooks/useContactMatches'
import { LoadingDots } from '@/components/LoadingDots'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Person { id: string; name: string; is_portal: boolean; avatar_url: string | null }

export default function AddGroupMemberPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { groupId } = useParams<{ groupId: string }>()
  const [existingKeys, setExistingKeys] = useState<Set<string> | null>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Person[]>([])
  const [adding, setAdding] = useState<string | null>(null)
  const { isNative, status: contactsStatus, contacts, matchByContact, scan } = useContactMatches()

  useEffect(() => {
    supabase.rpc('list_chat_group_members', { p_group_id: groupId }).then(({ data }) => {
      const rows = (data ?? []) as { portal_user_id: string | null; admin_user_id: string | null }[]
      setExistingKeys(new Set(rows.map((m) => `${m.portal_user_id !== null}-${m.portal_user_id ?? m.admin_user_id}`)))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId])

  const contactPeople = useMemo(() => {
    if (!existingKeys) return []
    const seen = new Set<string>()
    const people: Person[] = []
    for (const c of contacts) {
      const m = matchByContact.get(c.id)
      if (!m || seen.has(m.user_id) || existingKeys.has(`${m.is_portal}-${m.user_id}`)) continue
      seen.add(m.user_id)
      people.push({ id: m.user_id, name: m.name, is_portal: m.is_portal, avatar_url: m.avatar_url })
    }
    return people
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, matchByContact, existingKeys])

  useEffect(() => {
    if (!existingKeys) return
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc('search_people_to_message', { p_query: query })
      setResults(((data ?? []) as Person[]).filter((p) => !existingKeys.has(`${p.is_portal}-${p.id}`)))
    }, 150)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, existingKeys])

  useEffect(() => {
    if (isNative && contactsStatus === 'idle') scan()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNative, contactsStatus])

  const add = async (person: Person) => {
    if (adding) return
    setAdding(`${person.is_portal}-${person.id}`)
    try {
      const { error } = await supabase.rpc('add_chat_group_member', {
        p_group_id: groupId,
        p_target_portal_user_id: person.is_portal ? person.id : null,
        p_target_admin_user_id: person.is_portal ? null : person.id,
      })
      if (error) throw error
      router.push(`/chats/groups/${groupId}/info`)
    } catch (e) {
      toast.error(friendlyError(e))
      setAdding(null)
    }
  }

  if (!existingKeys) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4 shrink-0">
        <Link href={`/chats/groups/${groupId}/info`} className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="font-bold text-gs-text">{t('modal.addMemberTitle')}</h1>
      </div>

      <div className="shrink-0 mb-3">
        <div className="flex items-center gap-2 bg-gs-surface-2 border border-gs-border rounded-xl px-3 py-2.5">
          <Search size={16} className="text-gs-text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('modal.searchByName')}
            className="flex-1 bg-transparent outline-none text-[14.5px] font-sans"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {isNative && (
          <div className="mb-2">
            <p className="text-[11px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide px-1 mb-1.5">{t('modal.fromContacts')}</p>
            {contactsStatus === 'asking' || contactsStatus === 'loading' ? (
              <div className="py-4 flex justify-center"><LoadingDots /></div>
            ) : contactsStatus === 'denied' ? (
              <p className="text-gs-text-muted font-sans text-[12.5px] py-2 px-1">{t('modal.contactsDenied')}</p>
            ) : contactsStatus === 'error' ? (
              <p className="text-gs-text-muted font-sans text-[12.5px] py-2 px-1">{t('modal.contactsError')}</p>
            ) : contactPeople.length === 0 ? (
              <p className="text-gs-text-muted font-sans text-[12.5px] py-2 px-1">{t('modal.noneContactsOnApp')}</p>
            ) : (
              <div className="flex flex-col gap-1 mb-2">
                {contactPeople.map((p) => (
                  <button
                    key={`${p.is_portal}-${p.id}`}
                    disabled={adding === `${p.is_portal}-${p.id}`}
                    onClick={() => add(p)}
                    className="w-full flex items-center justify-between gap-3 bg-gs-surface border border-gs-border rounded-2xl p-3.5 hover:bg-gs-surface-2 cursor-pointer disabled:opacity-50 text-start"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Avatar url={p.avatar_url} name={p.name} size={36} />
                      <span className="font-sans text-[14.5px] text-gs-text truncate">{p.name}</span>
                    </span>
                    <span className="text-[11px] font-sans text-gs-text-muted shrink-0">{p.is_portal ? t('modal.resident') : t('modal.committee')}</span>
                  </button>
                ))}
              </div>
            )}
            <p className="text-[11px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide px-1 mt-3 mb-1.5 border-t border-gs-border pt-3">{t('modal.orSearchByName')}</p>
          </div>
        )}

        {results.length === 0 ? (
          <p className="text-center text-gs-text-muted font-sans text-[13.5px] py-12">
            {query ? t('modal.noOneFound') : t('modal.startTypingName')}
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {results.map((p) => (
              <button
                key={`${p.is_portal}-${p.id}`}
                disabled={adding === `${p.is_portal}-${p.id}`}
                onClick={() => add(p)}
                className="w-full flex items-center justify-between gap-3 bg-gs-surface border border-gs-border rounded-2xl p-3.5 hover:bg-gs-surface-2 cursor-pointer disabled:opacity-50 text-start"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Avatar url={p.avatar_url} name={p.name} size={36} />
                  <span className="font-sans text-[14.5px] text-gs-text truncate">{p.name}</span>
                </span>
                <span className="text-[11px] font-sans text-gs-text-muted shrink-0">{p.is_portal ? t('modal.resident') : t('modal.committee')}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
