'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { UsersRound, Search, X, Users, Clock3, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { friendlyError } from '@/lib/errors'
import { Avatar } from '@/components/Avatar'
import { useLanguage } from '@/lib/i18n/LanguageContext'

type Kind = 'manual' | 'group' | 'all_residents' | 'inactive_chats'
interface Person { id: string; name: string; is_portal: boolean; avatar_url: string | null }
interface GroupOption { kind: string; source_group_id: string | null; name: string; recipient_count: number }

export default function NewAudiencePage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { loading: userLoading } = useMyIdentity()
  const [kind, setKind] = useState<Kind | null>(null)
  const [name, setName] = useState('')
  const [groups, setGroups] = useState<GroupOption[]>([])
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)
  const [inactiveDays, setInactiveDays] = useState(30)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Person[]>([])
  const [selectedPeople, setSelectedPeople] = useState<Person[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (kind !== 'group') return
    supabase.rpc('list_broadcast_audience_candidates').then(({ data }) => {
      setGroups(((data ?? []) as GroupOption[]).filter((c) => c.kind === 'group'))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind])

  useEffect(() => {
    if (kind !== 'manual') return
    const selectedKeys = new Set(selectedPeople.map((p) => `${p.is_portal}-${p.id}`))
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc('search_people_to_message', { p_query: query })
      setResults(((data ?? []) as Person[]).filter((p) => !selectedKeys.has(`${p.is_portal}-${p.id}`)))
    }, 150)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, kind, selectedPeople])

  const toggleSelected = (p: Person) => {
    setSelectedPeople((cur) => cur.some((s) => s.id === p.id && s.is_portal === p.is_portal) ? cur : [...cur, p])
    setResults((cur) => cur.filter((r) => !(r.id === p.id && r.is_portal === p.is_portal)))
  }
  const removeSelected = (p: Person) => {
    setSelectedPeople((cur) => cur.filter((s) => !(s.id === p.id && s.is_portal === p.is_portal)))
  }

  const canSave =
    !!name.trim() && kind !== null && (
      (kind === 'group' && !!selectedGroupId) ||
      (kind === 'all_residents') ||
      (kind === 'inactive_chats' && inactiveDays > 0) ||
      (kind === 'manual' && selectedPeople.length > 0)
    )

  const save = async () => {
    if (!canSave || saving) return
    setSaving(true)
    try {
      const { data, error } = await supabase.rpc('create_broadcast_audience', {
        p_name: name.trim(),
        p_kind: kind,
        p_source_group_id: kind === 'group' ? selectedGroupId : null,
        p_inactive_days: kind === 'inactive_chats' ? inactiveDays : null,
        p_member_portal_ids: kind === 'manual' ? selectedPeople.filter((p) => p.is_portal).map((p) => p.id) : null,
        p_member_admin_ids: kind === 'manual' ? selectedPeople.filter((p) => !p.is_portal).map((p) => p.id) : null,
      })
      if (error) throw error
      router.push(`/broadcast/compose/${data}`)
    } catch (e) {
      toast.error(friendlyError(e))
      setSaving(false)
    }
  }

  if (userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4 shrink-0">
        <Link href="/broadcast/new" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="font-bold text-gs-text">{t('broadcast.createAudienceTitle')}</h1>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col gap-3">
        {!kind ? (
          <div className="flex flex-col gap-1">
            {([
              ['manual', UserRound, t('broadcast.pickKindManual')],
              ['group', UsersRound, t('broadcast.pickKindGroup')],
              ['all_residents', Users, t('broadcast.pickKindAllResidents')],
              ['inactive_chats', Clock3, t('broadcast.pickKindInactiveChats')],
            ] as const).map(([k, Icon, label]) => (
              <button
                key={k}
                onClick={() => setKind(k)}
                className="w-full flex items-center gap-3 px-2 py-3 hover:bg-gs-surface-2 rounded-xl cursor-pointer text-start"
              >
                <div className="w-10 h-10 rounded-full bg-gs-surface-2 flex items-center justify-center shrink-0">
                  <Icon size={17} className="text-gs-primary" />
                </div>
                <span className="font-sans text-[14px] text-gs-text">{label}</span>
              </button>
            ))}
          </div>
        ) : (
          <>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('broadcast.audienceNamePlaceholder')}
              className="w-full bg-gs-surface-2 border border-gs-border rounded-xl px-3.5 py-2.5 text-[14px] font-sans outline-none focus:border-gs-primary"
            />

            {kind === 'group' && (
              <div className="flex flex-col gap-1">
                {groups.length === 0 ? (
                  <p className="text-center text-gs-text-muted font-sans text-[13px] py-6">{t('broadcast.noGroupsYouAdmin')}</p>
                ) : groups.map((g) => (
                  <button
                    key={g.source_group_id}
                    onClick={() => setSelectedGroupId(g.source_group_id)}
                    className="w-full flex items-center gap-3 px-2 py-2.5 hover:bg-gs-surface-2 rounded-xl cursor-pointer text-start"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block font-sans text-[14px] text-gs-text truncate">{g.name}</span>
                      <span className="block font-sans text-[12px] text-gs-text-muted">{t('broadcast.recipientsCount', { count: g.recipient_count })}</span>
                    </span>
                    <span className={`w-5 h-5 rounded-full border-2 shrink-0 ${selectedGroupId === g.source_group_id ? 'border-gs-primary bg-gs-primary' : 'border-gs-border'}`} />
                  </button>
                ))}
              </div>
            )}

            {kind === 'inactive_chats' && (
              <label className="flex items-center justify-between gap-3 px-2">
                <span className="font-sans text-[14px] text-gs-text">{t('broadcast.inactiveDaysLabel')}</span>
                <input
                  type="number"
                  min={1}
                  value={inactiveDays}
                  onChange={(e) => setInactiveDays(Math.max(1, Number(e.target.value) || 1))}
                  className="w-20 bg-gs-surface-2 border border-gs-border rounded-lg px-2 py-1.5 text-[14px] font-sans outline-none focus:border-gs-primary text-center"
                />
              </label>
            )}

            {kind === 'manual' && (
              <>
                {selectedPeople.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {selectedPeople.map((p) => (
                      <span key={`${p.is_portal}-${p.id}`} className="flex items-center gap-1.5 bg-gs-surface-2 rounded-full ps-1 pe-2.5 py-1">
                        <Avatar url={p.avatar_url} name={p.name} size={22} />
                        <span className="text-[12.5px] font-sans text-gs-text">{p.name}</span>
                        <button onClick={() => removeSelected(p)} className="text-gs-text-muted hover:text-gs-text cursor-pointer"><X size={13} /></button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2 bg-gs-surface-2 border border-gs-border rounded-xl px-3 py-2">
                  <Search size={15} className="text-gs-text-muted" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('modal.searchByName')}
                    className="flex-1 bg-transparent outline-none text-[14px] font-sans"
                  />
                </div>
                <div className="flex flex-col gap-1 max-h-60 overflow-y-auto">
                  {results.map((p) => (
                    <button
                      key={`${p.is_portal}-${p.id}`}
                      onClick={() => toggleSelected(p)}
                      className="w-full flex items-center gap-2.5 bg-gs-surface border border-gs-border rounded-2xl p-3 cursor-pointer text-start"
                    >
                      <Avatar url={p.avatar_url} name={p.name} size={32} />
                      <span className="font-sans text-[14px] text-gs-text truncate">{p.name}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {kind && (
        <button
          onClick={save}
          disabled={!canSave || saving}
          className="w-full bg-gs-primary text-white rounded-xl py-3 font-sans font-semibold cursor-pointer disabled:opacity-50 shrink-0 mt-3"
        >
          {t('broadcast.save')}
        </button>
      )}
    </div>
  )
}
