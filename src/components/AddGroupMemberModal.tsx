'use client'
import { useEffect, useMemo, useState } from 'react'
import { X, Search } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/errors'
import { toast } from 'sonner'
import { Avatar } from '@/components/Avatar'
import { useContactMatches } from '@/hooks/useContactMatches'
import { LoadingDots } from '@/components/LoadingDots'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Person { id: string; name: string; is_portal: boolean; avatar_url: string | null }

export default function AddGroupMemberModal({
  groupId, existingKeys, onClose, onAdded,
}: {
  groupId: string
  existingKeys: Set<string>
  onClose: () => void
  onAdded: () => void
}) {
  const supabase = createClient()
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Person[]>([])
  const [adding, setAdding] = useState<string | null>(null)
  const { isNative, status: contactsStatus, contacts, matchByContact, scan } = useContactMatches()

  const contactPeople = useMemo(() => {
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
  }, [contacts, matchByContact])

  useEffect(() => {
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('search_people_to_message', { p_query: query })
      setResults(((data ?? []) as Person[]).filter((p) => !existingKeys.has(`${p.is_portal}-${p.id}`)))
    }, 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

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
      onAdded()
    } catch (e) {
      toast.error(friendlyError(e))
      setAdding(null)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-gs-surface rounded-2xl w-full max-w-sm shadow-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gs-border">
          <h3 className="font-sans text-[14px] font-bold text-gs-text">{t('modal.addMemberTitle')}</h3>
          <button onClick={onClose} className="cursor-pointer text-gs-text-muted hover:text-gs-text"><X size={18} /></button>
        </div>
        {isNative && (
          <div className="px-3 pt-3">
            <p className="text-[11px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide mb-1.5">{t('modal.fromContacts')}</p>
            {contactsStatus === 'asking' || contactsStatus === 'loading' ? (
              <div className="py-4 flex justify-center"><LoadingDots /></div>
            ) : contactsStatus === 'denied' ? (
              <p className="text-gs-text-muted font-sans text-[12px] py-1">{t('modal.contactsDenied')}</p>
            ) : contactsStatus === 'error' ? (
              <p className="text-gs-text-muted font-sans text-[12px] py-1">{t('modal.contactsError')}</p>
            ) : contactPeople.length === 0 ? (
              <p className="text-gs-text-muted font-sans text-[12px] py-1">{t('modal.noneContactsOnApp')}</p>
            ) : (
              <div className="max-h-36 overflow-y-auto flex flex-col">
                {contactPeople.map((p) => (
                  <button
                    key={`${p.is_portal}-${p.id}`}
                    disabled={adding === `${p.is_portal}-${p.id}`}
                    onClick={() => add(p)}
                    className="w-full flex items-center justify-between gap-2 px-1 py-2 hover:bg-gs-surface-2 cursor-pointer disabled:opacity-50 text-start rounded-lg"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Avatar url={p.avatar_url} name={p.name} size={30} />
                      <span className="font-sans text-[14px] text-gs-text truncate">{p.name}</span>
                    </span>
                    <span className="text-[11px] font-sans text-gs-text-muted shrink-0">{p.is_portal ? t('modal.resident') : t('modal.committee')}</span>
                  </button>
                ))}
              </div>
            )}
            <p className="text-[11px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide mt-3 mb-1 border-t border-gs-border pt-3">{t('modal.orSearchByName')}</p>
          </div>
        )}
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
        <div className="max-h-72 overflow-y-auto pb-2">
          {results.length === 0 ? (
            <p className="text-center text-gs-text-muted font-sans text-[13px] py-6">
              {query ? t('modal.noOneFound') : t('modal.startTypingName')}
            </p>
          ) : results.map((p) => (
            <button
              key={`${p.is_portal}-${p.id}`}
              disabled={adding === `${p.is_portal}-${p.id}`}
              onClick={() => add(p)}
              className="w-full flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-gs-surface-2 cursor-pointer disabled:opacity-50 text-start"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Avatar url={p.avatar_url} name={p.name} size={30} />
                <span className="font-sans text-[14px] text-gs-text truncate">{p.name}</span>
              </span>
              <span className="text-[11px] font-sans text-gs-text-muted shrink-0">{p.is_portal ? t('modal.resident') : t('modal.committee')}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
