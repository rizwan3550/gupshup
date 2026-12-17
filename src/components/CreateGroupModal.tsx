'use client'
import { useEffect, useMemo, useState } from 'react'
import { X, Search, Check } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/errors'
import { toast } from 'sonner'
import { Avatar } from '@/components/Avatar'
import { useContactMatches } from '@/hooks/useContactMatches'
import { LoadingDots } from '@/components/LoadingDots'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Person { id: string; name: string; is_portal: boolean; avatar_url: string | null }

export default function CreateGroupModal({ onClose, onCreated }: { onClose: () => void; onCreated: (groupId: string) => void }) {
  const supabase = createClient()
  const { t } = useLanguage()
  const [step, setStep] = useState<'name' | 'members'>('name')
  const [name, setName] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Person[]>([])
  const [selected, setSelected] = useState<Person[]>([])
  const [creating, setCreating] = useState(false)
  const { isNative, status: contactsStatus, contacts, matchByContact, scan } = useContactMatches()

  // One row per real person, not per device contact (someone can be
  // saved under two numbers) -- first match wins.
  const contactPeople = useMemo(() => {
    const seen = new Set<string>()
    const people: Person[] = []
    for (const c of contacts) {
      const m = matchByContact.get(c.id)
      if (!m || seen.has(m.user_id)) continue
      seen.add(m.user_id)
      people.push({ id: m.user_id, name: m.name, is_portal: m.is_portal, avatar_url: m.avatar_url })
    }
    return people
  }, [contacts, matchByContact])

  useEffect(() => {
    if (step !== 'members') return
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('search_people_to_message', { p_query: query })
      setResults((data ?? []) as Person[])
    }, 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, step])

  useEffect(() => {
    if (step === 'members' && isNative && contactsStatus === 'idle') scan()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, isNative, contactsStatus])

  const toggle = (p: Person) => {
    setSelected((prev) => (prev.some((s) => s.id === p.id && s.is_portal === p.is_portal)
      ? prev.filter((s) => !(s.id === p.id && s.is_portal === p.is_portal))
      : [...prev, p]))
  }

  const create = async () => {
    if (creating) return
    setCreating(true)
    try {
      const { data, error } = await supabase.rpc('create_chat_group', {
        p_name: name.trim(),
        p_member_portal_ids: selected.filter((s) => s.is_portal).map((s) => s.id),
        p_member_admin_ids: selected.filter((s) => !s.is_portal).map((s) => s.id),
      })
      if (error) throw error
      onCreated(data as string)
    } catch (e) {
      toast.error(friendlyError(e))
      setCreating(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-gs-surface rounded-2xl w-full max-w-sm shadow-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gs-border">
          <h3 className="font-sans text-[14px] font-bold text-gs-text">
            {step === 'name' ? t('modal.newGroupTitle') : t('modal.addMembersStepTitle')}
          </h3>
          <button onClick={onClose} className="cursor-pointer text-gs-text-muted hover:text-gs-text"><X size={18} /></button>
        </div>

        {step === 'name' ? (
          <div className="p-4 flex flex-col gap-3">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('modal.groupNamePlaceholder')}
              maxLength={100}
              className="w-full bg-gs-surface-2 border border-gs-border rounded-xl px-3 py-2.5 text-[14px] font-sans outline-none focus:border-gs-primary"
            />
            <button
              onClick={() => setStep('members')}
              disabled={name.trim().length < 1}
              className="bg-gs-primary text-white rounded-xl px-4 py-2.5 font-sans font-semibold text-[14px] cursor-pointer disabled:opacity-50"
            >
              {t('modal.next')}
            </button>
          </div>
        ) : (
          <>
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
                    {contactPeople.map((p) => {
                      const isSelected = selected.some((s) => s.id === p.id && s.is_portal === p.is_portal)
                      return (
                        <button
                          key={`${p.is_portal}-${p.id}`}
                          onClick={() => toggle(p)}
                          className="w-full flex items-center justify-between gap-2 px-1 py-2 hover:bg-gs-surface-2 cursor-pointer text-start rounded-lg"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Avatar url={p.avatar_url} name={p.name} size={30} />
                            <span className="font-sans text-[14px] text-gs-text truncate">{p.name}</span>
                          </span>
                          {isSelected && (
                            <span className="w-5 h-5 rounded-full bg-gs-primary flex items-center justify-center shrink-0">
                              <Check size={12} className="text-white" />
                            </span>
                          )}
                        </button>
                      )
                    })}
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
              {selected.length > 0 && (
                <p className="text-[12px] text-gs-text-muted font-sans mt-2">{t('modal.selectedCount', { count: selected.length })}</p>
              )}
            </div>
            <div className="max-h-64 overflow-y-auto pb-2">
              {results.length === 0 ? (
                <p className="text-center text-gs-text-muted font-sans text-[13px] py-6">
                  {query ? t('modal.noOneFound') : t('modal.startTypingName')}
                </p>
              ) : results.map((p) => {
                const isSelected = selected.some((s) => s.id === p.id && s.is_portal === p.is_portal)
                return (
                  <button
                    key={`${p.is_portal}-${p.id}`}
                    onClick={() => toggle(p)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-gs-surface-2 cursor-pointer text-start"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Avatar url={p.avatar_url} name={p.name} size={30} />
                      <span className="font-sans text-[14px] text-gs-text truncate">{p.name}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-sans text-gs-text-muted">{p.is_portal ? t('modal.resident') : t('modal.committee')}</span>
                      {isSelected && (
                        <span className="w-5 h-5 rounded-full bg-gs-primary flex items-center justify-center shrink-0">
                          <Check size={12} className="text-white" />
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="p-3 border-t border-gs-border">
              <button
                onClick={create}
                disabled={creating}
                className="w-full bg-gs-primary text-white rounded-xl px-4 py-2.5 font-sans font-semibold text-[14px] cursor-pointer disabled:opacity-50"
              >
                {creating ? t('modal.creating') : `${t('modal.createGroup')}${selected.length ? ` (${selected.length})` : ''}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
