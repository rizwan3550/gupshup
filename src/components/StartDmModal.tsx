'use client'
import { useEffect, useState } from 'react'
import { X, Search } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/errors'
import { toast } from 'sonner'
import { Avatar } from '@/components/Avatar'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Person { id: string; name: string; is_portal: boolean; avatar_url: string | null }

export default function StartDmModal({ onClose, onStarted }: { onClose: () => void; onStarted: (groupId: string) => void }) {
  const supabase = createClient()
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Person[]>([])
  const [starting, setStarting] = useState(false)

  useEffect(() => {
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('search_people_to_message', { p_query: query })
      setResults((data ?? []) as Person[])
    }, 150)
    return () => clearTimeout(t)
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
      onStarted(data as string)
    } catch (e) {
      toast.error(friendlyError(e))
      setStarting(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-gs-surface rounded-2xl w-full max-w-sm shadow-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gs-border">
          <h3 className="font-sans text-[14px] font-bold text-gs-text">{t('modal.newMessageTitle')}</h3>
          <button onClick={onClose} className="cursor-pointer text-gs-text-muted hover:text-gs-text"><X size={18} /></button>
        </div>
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
              disabled={starting}
              onClick={() => start(p)}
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
