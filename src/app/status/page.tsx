'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { BottomNav } from '@/components/BottomNav'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface StatusRow {
  id: string; poster_portal_user_id: string | null; poster_admin_user_id: string | null
  poster_name: string; poster_avatar_url: string | null
  kind: 'text' | 'image'; body: string | null; background_color: string | null; attachment_url: string | null
  created_at: string; expires_at: string; is_mine: boolean; viewed_by_me: boolean
}

interface PosterGroup {
  key: string; name: string; avatarUrl: string | null; isMine: boolean; allSeen: boolean
  latestAt: string; statuses: StatusRow[]
}

const posterKey = (r: StatusRow) => r.poster_portal_user_id ? `p-${r.poster_portal_user_id}` : `a-${r.poster_admin_user_id}`

export default function StatusPage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { loading, loggedIn, myName, myAvatarUrl } = useMyIdentity()
  const [rows, setRows] = useState<StatusRow[] | null>(null)

  const load = () => {
    supabase.rpc('list_active_statuses').then(({ data }) => setRows((data ?? []) as StatusRow[]))
  }

  useEffect(() => {
    if (!loading && loggedIn) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, loggedIn])

  if (loading || rows === null) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('common.needAccount')}</div>

  const groups = new Map<string, PosterGroup>()
  for (const r of rows) {
    const key = posterKey(r)
    const g = groups.get(key)
    if (!g) {
      groups.set(key, { key, name: r.poster_name, avatarUrl: r.poster_avatar_url, isMine: r.is_mine, allSeen: r.viewed_by_me, latestAt: r.created_at, statuses: [r] })
    } else {
      g.allSeen = g.allSeen && r.viewed_by_me
      g.statuses.push(r)
    }
  }
  const myGroup = [...groups.values()].find((g) => g.isMine)
  const others = [...groups.values()].filter((g) => !g.isMine).sort((a, b) => (a.allSeen === b.allSeen ? 0 : a.allSeen ? 1 : -1))

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="px-5 pt-5 pb-3 shrink-0">
        <h1 className="text-xl font-bold text-gs-text">{t('status.title')}</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-20">
        <div className="px-5 pb-3">
          {myGroup ? (
            <Link href={`/status/view/${myGroup.key}`} className="flex items-center gap-3 py-2">
              <RingAvatar url={myGroup.avatarUrl} name={myGroup.name} seen={false} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gs-text truncate">{t('status.myStatus')}</p>
                <p className="text-[12.5px] text-gs-text-muted">{t('status.tapToView')}</p>
              </div>
              <Link href="/status/add" className="bg-gs-primary text-white rounded-full w-9 h-9 flex items-center justify-center shrink-0"><Plus size={18} /></Link>
            </Link>
          ) : (
            <Link href="/status/add" className="flex items-center gap-3 py-2">
              <div className="relative shrink-0">
                <Avatar url={myAvatarUrl} name={myName} size={54} />
                <span className="absolute -bottom-0.5 -end-0.5 bg-gs-primary text-white rounded-full w-5 h-5 flex items-center justify-center border-2 border-gs-bg"><Plus size={12} /></span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gs-text truncate">{t('status.myStatus')}</p>
                <p className="text-[12.5px] text-gs-text-muted">{t('status.addStatusHint')}</p>
              </div>
            </Link>
          )}
        </div>

        {others.length > 0 && (
          <div className="border-t border-gs-border pt-2">
            <p className="px-5 pb-1 text-[11px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide">{t('status.recentUpdates')}</p>
            {others.map((g) => (
              <Link key={g.key} href={`/status/view/${g.key}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-gs-surface-2">
                <RingAvatar url={g.avatarUrl} name={g.name} seen={g.allSeen} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gs-text truncate">{g.name}</p>
                  <p className="text-[12.5px] text-gs-text-muted">{new Date(g.latestAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                </div>
              </Link>
            ))}
          </div>
        )}

        {others.length === 0 && !myGroup && (
          <p className="text-center text-gs-text-muted text-[13.5px] mt-10 px-6">{t('status.emptyHint')}</p>
        )}
      </div>

      <BottomNav />
    </div>
  )
}

function RingAvatar({ url, name, seen }: { url: string | null; name: string; seen: boolean }) {
  return (
    <div className={`rounded-full p-0.5 shrink-0 ${seen ? 'bg-gs-border' : 'bg-gs-primary'}`}>
      <div className="bg-gs-bg rounded-full p-0.5">
        <Avatar url={url} name={name} size={50} />
      </div>
    </div>
  )
}
