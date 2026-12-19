'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { X, Trash2, Eye } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Avatar } from '@/components/Avatar'
import { LoadingDots } from '@/components/LoadingDots'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'

interface StatusRow {
  id: string; poster_portal_user_id: string | null; poster_admin_user_id: string | null
  poster_name: string; poster_avatar_url: string | null
  kind: 'text' | 'image'; body: string | null; background_color: string | null; attachment_url: string | null
  created_at: string; is_mine: boolean
}
interface Viewer { viewer_name: string; viewer_avatar_url: string | null; viewed_at: string }

const DURATION_MS = 6000

export default function StatusViewPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const params = useParams<{ posterKey: string }>()
  const [all, setAll] = useState<StatusRow[] | null>(null)
  const [index, setIndex] = useState(0)
  const [progress, setProgress] = useState(0)
  const [showViewers, setShowViewers] = useState(false)
  const [viewers, setViewers] = useState<Viewer[] | null>(null)
  const rafRef = useRef<number | null>(null)
  const startRef = useRef<number>(0)

  useEffect(() => {
    supabase.rpc('list_active_statuses').then(({ data }) => {
      const rows = (data ?? []) as StatusRow[]
      const mine = rows.filter((r) => {
        const key = r.poster_portal_user_id ? `p-${r.poster_portal_user_id}` : `a-${r.poster_admin_user_id}`
        return key === params.posterKey
      })
      if (mine.length === 0) { router.replace('/status'); return }
      setAll(mine.slice().reverse())
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.posterKey])

  const current = useMemo(() => (all ? all[index] : null), [all, index])

  useEffect(() => {
    if (!current) return
    supabase.rpc('mark_status_viewed', { p_status_id: current.id })
    setProgress(0)
    startRef.current = performance.now()
    const tick = (now: number) => {
      const pct = Math.min(1, (now - startRef.current) / DURATION_MS)
      setProgress(pct)
      if (pct >= 1) {
        if (all && index < all.length - 1) setIndex((i) => i + 1)
        else router.push('/status')
      } else {
        rafRef.current = requestAnimationFrame(tick)
      }
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id])

  const goPrev = () => setIndex((i) => Math.max(0, i - 1))
  const goNext = () => { if (all && index < all.length - 1) setIndex((i) => i + 1); else router.push('/status') }

  const openViewers = async () => {
    if (!current) return
    setShowViewers(true)
    const { data } = await supabase.rpc('get_status_viewers', { p_status_id: current.id })
    setViewers((data ?? []) as Viewer[])
  }

  const remove = async () => {
    if (!current || !confirm(t('status.confirmDelete'))) return
    try {
      const { error } = await supabase.rpc('delete_status', { p_status_id: current.id })
      if (error) throw error
      router.push('/status')
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  if (!all || !current) return <div className="min-h-screen flex items-center justify-center bg-black"><LoadingDots /></div>

  return (
    <div className="fixed inset-0 bg-black z-[200] flex flex-col">
      <div className="flex gap-1 px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)]">
        {all.map((_, i) => (
          <div key={i} className="flex-1 h-1 bg-white/30 rounded-full overflow-hidden">
            <div className="h-full bg-white" style={{ width: `${i < index ? 100 : i === index ? progress * 100 : 0}%` }} />
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2.5 px-3 pt-3 pb-2">
        <Avatar url={current.poster_avatar_url} name={current.poster_name} size={34} />
        <div className="flex-1 min-w-0">
          <p className="text-white font-semibold text-[14px] truncate">{current.poster_name}</p>
          <p className="text-white/60 text-[11.5px]">{new Date(current.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
        </div>
        {current.is_mine && (
          <button onClick={remove} className="text-white/80 hover:text-white cursor-pointer p-1.5"><Trash2 size={19} /></button>
        )}
        <button onClick={() => router.push('/status')} className="text-white/80 hover:text-white cursor-pointer p-1.5"><X size={22} /></button>
      </div>

      <div className="flex-1 relative flex items-center justify-center overflow-hidden">
        <button onClick={goPrev} className="absolute inset-y-0 start-0 w-1/3 z-10 cursor-pointer" aria-label={t('status.previous')} />
        <button onClick={goNext} className="absolute inset-y-0 end-0 w-1/3 z-10 cursor-pointer" aria-label={t('status.next')} />
        {current.kind === 'image' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.attachment_url ?? ''} alt="" className="max-w-full max-h-full object-contain" />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-8" style={{ backgroundColor: current.background_color ?? '#0f9d8f' }}>
            <p className="text-white text-[22px] font-sans font-semibold text-center">{current.body}</p>
          </div>
        )}
        {current.kind === 'image' && current.body && (
          <p className="absolute bottom-16 start-0 end-0 text-center text-white text-[14.5px] font-sans px-6">{current.body}</p>
        )}
      </div>

      {current.is_mine && (
        <button onClick={openViewers} className="flex items-center justify-center gap-1.5 text-white/80 text-[13px] font-sans py-3 cursor-pointer">
          <Eye size={15} /> {t('status.viewedBy')}
        </button>
      )}

      {showViewers && (
        <div className="fixed inset-0 bg-black/60 z-[210] flex items-end" onClick={() => setShowViewers(false)}>
          <div className="bg-gs-surface rounded-t-2xl p-4 w-full max-h-[60vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-sans text-[14px] font-bold text-gs-text">{t('status.viewedBy')}</h3>
              <button onClick={() => setShowViewers(false)} className="cursor-pointer text-gs-text-muted hover:text-gs-text"><X size={18} /></button>
            </div>
            {viewers === null ? (
              <div className="py-6 flex justify-center"><LoadingDots /></div>
            ) : viewers.length === 0 ? (
              <p className="text-gs-text-muted text-[13.5px] text-center py-6">{t('status.noViewersYet')}</p>
            ) : (
              <div className="space-y-3">
                {viewers.map((v, i) => (
                  <div key={i} className="flex items-center gap-2.5">
                    <Avatar url={v.viewer_avatar_url} name={v.viewer_name} size={34} />
                    <span className="flex-1 font-sans text-[14px] text-gs-text">{v.viewer_name}</span>
                    <span className="font-sans text-[11.5px] text-gs-text-muted">{new Date(v.viewed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
