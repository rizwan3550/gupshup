'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Megaphone, Plus, UsersRound, Clock3, Users } from 'lucide-react'
import { toast } from 'sonner'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { friendlyError } from '@/lib/errors'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Candidate { kind: 'group' | 'all_residents' | 'inactive_chats'; source_group_id: string | null; name: string; recipient_count: number; inactive_days: number | null }
interface SavedAudience { id: string; kind: string; name: string; recipient_count: number; created_at: string }
type Selection = { source: 'candidate'; candidate: Candidate } | { source: 'saved'; audienceId: string }

function kindIcon(kind: string) {
  if (kind === 'group') return UsersRound
  if (kind === 'inactive_chats') return Clock3
  if (kind === 'all_residents') return Users
  return Megaphone
}

export default function NewBroadcastPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { loading: userLoading, loggedIn, isGroupAdmin } = useMyIdentity()
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [saved, setSaved] = useState<SavedAudience[]>([])
  const [dataLoading, setDataLoading] = useState(true)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isGroupAdmin) { setDataLoading(false); return }
    Promise.all([
      supabase.rpc('list_broadcast_audience_candidates'),
      supabase.rpc('list_my_saved_broadcast_audiences'),
    ]).then(([c, s]) => {
      setCandidates((c.data ?? []) as Candidate[])
      setSaved((s.data ?? []) as SavedAudience[])
      setDataLoading(false)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGroupAdmin])

  const next = async () => {
    if (!selection || submitting) return
    setSubmitting(true)
    try {
      if (selection.source === 'saved') {
        router.push(`/broadcast/compose/${selection.audienceId}`)
        return
      }
      const c = selection.candidate
      const { data, error } = await supabase.rpc('create_broadcast_audience', {
        p_name: c.name, p_kind: c.kind, p_source_group_id: c.source_group_id, p_inactive_days: c.inactive_days,
      })
      if (error) throw error
      router.push(`/broadcast/compose/${data}`)
    } catch (e) {
      toast.error(friendlyError(e))
      setSubmitting(false)
    }
  }

  if (userLoading || dataLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('common.needAccount')}</div>
  if (!isGroupAdmin) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('broadcast.groupAdminOnly')}</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-2 shrink-0">
        <Link href="/" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <Megaphone size={18} className="text-gs-primary" />
        <h1 className="font-bold text-gs-text">{t('broadcast.title')}</h1>
      </div>

      <div className="flex-1 overflow-y-auto">
        <Link
          href="/broadcast/new/audience"
          className="w-full flex items-center gap-3 px-2 py-3 hover:bg-gs-surface-2 rounded-xl cursor-pointer"
        >
          <div className="w-10 h-10 rounded-full bg-gs-primary/10 flex items-center justify-center shrink-0">
            <Plus size={18} className="text-gs-primary" />
          </div>
          <span className="font-sans text-[14px] font-semibold text-gs-text">{t('broadcast.newAudience')}</span>
        </Link>

        {candidates.length > 0 && (
          <>
            <p className="px-2 pt-4 pb-1 text-[12px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide">{t('broadcast.suggestedAudiences')}</p>
            {candidates.map((c) => {
              const Icon = kindIcon(c.kind)
              const isSelected = selection?.source === 'candidate' && selection.candidate.kind === c.kind && selection.candidate.source_group_id === c.source_group_id
              return (
                <button
                  key={`${c.kind}-${c.source_group_id ?? ''}`}
                  onClick={() => setSelection({ source: 'candidate', candidate: c })}
                  className="w-full flex items-center gap-3 px-2 py-2.5 hover:bg-gs-surface-2 rounded-xl cursor-pointer text-start"
                >
                  <div className="w-10 h-10 rounded-full bg-gs-surface-2 flex items-center justify-center shrink-0">
                    <Icon size={17} className="text-gs-text-muted" />
                  </div>
                  <span className="flex-1 min-w-0">
                    <span className="block font-sans text-[14px] text-gs-text truncate">{c.name}</span>
                    <span className="block font-sans text-[12px] text-gs-text-muted">{t('broadcast.recipientsCount', { count: c.recipient_count })}</span>
                  </span>
                  <span className={`w-5 h-5 rounded-full border-2 shrink-0 ${isSelected ? 'border-gs-primary bg-gs-primary' : 'border-gs-border'}`} />
                </button>
              )
            })}
          </>
        )}

        {saved.length > 0 && (
          <>
            <p className="px-2 pt-4 pb-1 text-[12px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide">{t('broadcast.existingAudiences')}</p>
            {saved.map((a) => {
              const Icon = kindIcon(a.kind)
              const isSelected = selection?.source === 'saved' && selection.audienceId === a.id
              return (
                <button
                  key={a.id}
                  onClick={() => setSelection({ source: 'saved', audienceId: a.id })}
                  className="w-full flex items-center gap-3 px-2 py-2.5 hover:bg-gs-surface-2 rounded-xl cursor-pointer text-start"
                >
                  <div className="w-10 h-10 rounded-full bg-gs-surface-2 flex items-center justify-center shrink-0">
                    <Icon size={17} className="text-gs-text-muted" />
                  </div>
                  <span className="flex-1 min-w-0">
                    <span className="block font-sans text-[14px] text-gs-text truncate">{a.name}</span>
                    <span className="block font-sans text-[12px] text-gs-text-muted">{t('broadcast.recipientsCount', { count: a.recipient_count })}</span>
                  </span>
                  <span className={`w-5 h-5 rounded-full border-2 shrink-0 ${isSelected ? 'border-gs-primary bg-gs-primary' : 'border-gs-border'}`} />
                </button>
              )
            })}
          </>
        )}
      </div>

      <button
        onClick={next}
        disabled={!selection || submitting}
        className="w-full bg-gs-primary text-white rounded-xl py-3 font-sans font-semibold cursor-pointer disabled:opacity-50 shrink-0"
      >
        {t('broadcast.next')}
      </button>
    </div>
  )
}
