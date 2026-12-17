'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Play } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { friendlyError } from '@/lib/errors'
import { TONES, type ToneId, playTone, getStoredTone, setStoredTone } from '@/lib/notificationTones'

type Category = 'messages' | 'groups' | 'calls'
const SECTIONS: { category: Category; title: string; blurb: string }[] = [
  { category: 'messages', title: 'Messages', blurb: 'Direct messages from another person' },
  { category: 'groups', title: 'Groups', blurb: 'Village, committee, and private group chats' },
  { category: 'calls', title: 'Calls', blurb: 'Incoming voice and video calls' },
]

function Toggle({ on, onToggle, disabled }: { on: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button onClick={onToggle} disabled={disabled} className="shrink-0 cursor-pointer disabled:opacity-50">
      <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-gs-primary' : 'bg-gs-surface-2'}`}>
        <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${on ? 'translate-x-5' : 'translate-x-1'}`} />
      </span>
    </button>
  )
}

export default function NotificationsSettingsPage() {
  const supabase = createClient()
  const { loading: userLoading, loggedIn } = useMyIdentity()
  const [enabled, setEnabled] = useState<Record<Category, boolean>>({ messages: true, groups: true, calls: true })
  const [tones, setTones] = useState<Record<Category, ToneId>>({ messages: 'default', groups: 'default', calls: 'default' })
  const [openTonePicker, setOpenTonePicker] = useState<Category | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<Category | null>(null)

  useEffect(() => {
    if (userLoading || !loggedIn) { if (!userLoading) setLoading(false); return }
    (async () => {
      const { data } = await supabase.rpc('get_my_notification_prefs').single()
      const row = data as { messages_enabled: boolean; groups_enabled: boolean; calls_enabled: boolean } | null
      if (row) setEnabled({ messages: row.messages_enabled, groups: row.groups_enabled, calls: row.calls_enabled })
      setTones({ messages: getStoredTone('messages'), groups: getStoredTone('groups'), calls: getStoredTone('calls') })
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, loggedIn])

  const toggle = async (category: Category) => {
    if (busy) return
    const next = !enabled[category]
    setBusy(category)
    setEnabled((cur) => ({ ...cur, [category]: next }))
    try {
      const { error } = await supabase.rpc('set_my_notification_pref', { p_category: category, p_enabled: next })
      if (error) throw error
    } catch (e) {
      setEnabled((cur) => ({ ...cur, [category]: !next }))
      toast.error(friendlyError(e))
    } finally {
      setBusy(null)
    }
  }

  const pickTone = (category: Category, id: ToneId) => {
    setTones((cur) => ({ ...cur, [category]: id }))
    setStoredTone(category, id)
    playTone(id)
  }

  if (userLoading || loading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">You need an account to view this.</div>

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="flex items-center gap-3 px-5 pt-5 pb-3 shrink-0">
        <Link href="/settings" className="text-gs-text-muted hover:text-gs-text"><ArrowLeft size={20} /></Link>
        <h1 className="text-xl font-bold text-gs-text">Notifications</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-20">
        {SECTIONS.map(({ category, title, blurb }) => (
          <div key={category} className="border-t border-gs-border">
            <div className="px-5 pt-4 pb-1">
              <p className="text-[12px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide">{title}</p>
            </div>
            <div className="flex items-center gap-3 px-5 py-3.5">
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-sans text-gs-text">Notifications</p>
                <p className="text-[12px] font-sans text-gs-text-muted">{blurb}</p>
              </div>
              <Toggle on={enabled[category]} onToggle={() => toggle(category)} disabled={busy === category} />
            </div>
            <button
              onClick={() => setOpenTonePicker(openTonePicker === category ? null : category)}
              disabled={!enabled[category]}
              className="w-full flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-left disabled:opacity-40 disabled:cursor-default"
            >
              <span className="text-[14px] font-sans text-gs-text">Sound</span>
              <span className="text-[13px] font-sans text-gs-text-muted">{TONES.find((t) => t.id === tones[category])?.label}</span>
            </button>
            {openTonePicker === category && (
              <div className="px-5 pb-3 flex flex-col gap-1">
                {TONES.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 py-1.5">
                    <button onClick={() => pickTone(category, t.id)} className="flex-1 text-left flex items-center gap-2 cursor-pointer">
                      <span className={`w-4 h-4 rounded-full border-2 shrink-0 ${tones[category] === t.id ? 'bg-gs-primary border-gs-primary' : 'border-gs-border'}`} />
                      <span className="text-[13.5px] font-sans text-gs-text">{t.label}</span>
                    </button>
                    {t.id !== 'none' && (
                      <button onClick={() => playTone(t.id)} className="text-gs-text-muted hover:text-gs-primary cursor-pointer p-1" title="Preview">
                        <Play size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        <p className="px-5 pt-5 text-[12px] font-sans text-gs-text-muted leading-relaxed">
          The on/off switch above controls push notifications everywhere, including when the app is closed.
          Sound choices here apply to this device's in-app alerts only — background notification sounds
          still use your phone's default notification tone for now.
        </p>
      </div>
    </div>
  )
}
