'use client'
import { useEffect, useState } from 'react'
import { X, Search } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { friendlyError } from '@/lib/errors'
import { toast } from 'sonner'
import { Avatar } from '@/components/Avatar'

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
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Person[]>([])
  const [adding, setAdding] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('search_people_to_message', { p_query: query })
      setResults(((data ?? []) as Person[]).filter((p) => !existingKeys.has(`${p.is_portal}-${p.id}`)))
    }, 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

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
      <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
          <h3 className="font-sans text-[14px] font-bold text-slate-800">Add member</h3>
          <button onClick={onClose} className="cursor-pointer text-slate-400 hover:text-slate-600"><X size={18} /></button>
        </div>
        <div className="p-3">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <Search size={15} className="text-slate-400" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name…"
              className="flex-1 bg-transparent outline-none text-[14px] font-sans"
            />
          </div>
        </div>
        <div className="max-h-72 overflow-y-auto pb-2">
          {results.length === 0 ? (
            <p className="text-center text-slate-400 font-sans text-[13px] py-6">
              {query ? 'No one found' : 'Start typing a name'}
            </p>
          ) : results.map((p) => (
            <button
              key={`${p.is_portal}-${p.id}`}
              disabled={adding === `${p.is_portal}-${p.id}`}
              onClick={() => add(p)}
              className="w-full flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-slate-50 cursor-pointer disabled:opacity-50 text-left"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Avatar url={p.avatar_url} name={p.name} size={30} />
                <span className="font-sans text-[14px] text-slate-800 truncate">{p.name}</span>
              </span>
              <span className="text-[11px] font-sans text-slate-400 shrink-0">{p.is_portal ? 'Resident' : 'Committee'}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
