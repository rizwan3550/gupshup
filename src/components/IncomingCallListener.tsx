'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Phone, PhoneOff, Video } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { Avatar } from '@/components/Avatar'
import { friendlyError } from '@/lib/errors'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import { callDebugLog } from '@/lib/callDebugLog'

interface IncomingCall {
  id: string
  group_id: string
  kind: 'voice' | 'video'
  callerName: string
  callerAvatarUrl: string | null
}

function playRingBeep(ctx: AudioContext) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.frequency.value = 880
  osc.type = 'sine'
  gain.gain.setValueAtTime(0, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(0.25, ctx.currentTime + 0.02)
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.35)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start()
  osc.stop(ctx.currentTime + 0.35)
}

// Mounted once in layout.tsx, alongside PushSetup. Two independent ways to
// learn about an incoming call:
// - Realtime (below): the app is already alive, catches the INSERT on
//   `calls` directly -- this is what draws the full-screen overlay.
// - Native (this file's App.addListener('appUrlOpen', ...) effect): the
//   app was backgrounded/killed, Android's IncomingCallService posted its
//   own system notification already, and the user tapped Accept/Decline
//   on IT -- by the time the app is alive enough to run this effect, the
//   ringing was already handled natively, so this just forwards the
//   result to /calls/[callId] instead of drawing a second ring overlay.
export function IncomingCallListener() {
  const router = useRouter()
  const supabase = createClient()
  const { t } = useLanguage()
  const { loading, portalUserId, committeeAdminId } = useMyIdentity()
  const [incoming, setIncoming] = useState<IncomingCall | null>(null)
  const myId = portalUserId ?? committeeAdminId

  useEffect(() => {
    callDebugLog('IncomingCallListener mounted', { isNative: Capacitor.isNativePlatform() })
    if (!Capacitor.isNativePlatform()) return
    const sub = App.addListener('appUrlOpen', ({ url }) => {
      callDebugLog('appUrlOpen received', { url })
      let parsed: URL
      try {
        parsed = new URL(url)
      } catch {
        callDebugLog('appUrlOpen: URL parse failed', { url })
        return
      }
      if (parsed.protocol !== 'gupshup:' || parsed.hostname !== 'call') {
        callDebugLog('appUrlOpen: protocol/host mismatch', { protocol: parsed.protocol, hostname: parsed.hostname })
        return
      }
      const callId = parsed.pathname.replace(/^\//, '')
      const action = parsed.searchParams.get('action')
      callDebugLog('appUrlOpen parsed', { callId, action })
      if (!callId || !action) return
      setIncoming(null)
      if (action === 'accept') router.push(`/calls/${callId}?autoaccept=1`)
      else if (action === 'decline') router.push(`/calls/${callId}?autodecline=1`)
      else router.push(`/calls/${callId}`)
    })
    return () => { sub.then((h) => h.remove()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (loading || !myId) return
    let cancelled = false
    let channel: ReturnType<typeof supabase.channel> | null = null

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) supabase.realtime.setAuth(session.access_token)
    })

    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (cancelled) return
      if (session?.access_token) supabase.realtime.setAuth(session.access_token)

      const filter = portalUserId
        ? `callee_portal_user_id=eq.${portalUserId}`
        : `callee_admin_user_id=eq.${committeeAdminId}`

      channel = supabase
        .channel(`incoming-calls:${myId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'calls', filter },
          async (payload) => {
            const row = payload.new as {
              id: string; group_id: string; kind: 'voice' | 'video'; status: string
              caller_portal_user_id: string | null; caller_admin_user_id: string | null
            }
            if (row.status !== 'ringing') return
            const [{ data: name }, { data: avatar }] = await Promise.all([
              supabase.rpc('resolve_chat_sender_name', { p_sender_portal_user_id: row.caller_portal_user_id, p_sender_admin_user_id: row.caller_admin_user_id }),
              supabase.rpc('resolve_chat_sender_avatar', { p_portal_user_id: row.caller_portal_user_id, p_admin_user_id: row.caller_admin_user_id }),
            ])
            setIncoming({
              id: row.id, group_id: row.group_id, kind: row.kind,
              callerName: (name as string | null) ?? 'Unknown',
              callerAvatarUrl: (avatar as string | null) ?? null,
            })
          })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter },
          (payload) => {
            const row = payload.new as { id: string; status: string }
            setIncoming((cur) => (cur && cur.id === row.id && row.status !== 'ringing') ? null : cur)
          })
        .subscribe()
    })()

    return () => {
      cancelled = true
      authListener.subscription.unsubscribe()
      if (channel) supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, myId, portalUserId, committeeAdminId])

  useEffect(() => {
    if (!incoming) return
    const ctx = new AudioContext()
    playRingBeep(ctx)
    const iv = setInterval(() => playRingBeep(ctx), 1000)
    if (navigator.vibrate) navigator.vibrate([500, 300, 500, 300, 500])
    return () => { clearInterval(iv); ctx.close() }
  }, [incoming])

  const accept = async () => {
    if (!incoming) return
    const id = incoming.id
    const { error } = await supabase.rpc('accept_call', { p_call_id: id })
    setIncoming(null)
    if (error) { toast.error(friendlyError(error)); return }
    router.push(`/calls/${id}`)
  }

  const decline = async () => {
    if (!incoming) return
    const id = incoming.id
    setIncoming(null)
    await supabase.rpc('decline_call', { p_call_id: id })
  }

  if (!incoming) return null

  return (
    <div className="fixed inset-0 z-[200] bg-gs-bg flex flex-col items-center justify-between py-16 px-6">
      <div className="flex-1 flex flex-col items-center justify-center gap-4">
        <Avatar url={incoming.callerAvatarUrl} name={incoming.callerName} size={120} />
        <h2 className="text-2xl font-bold text-gs-text">{incoming.callerName}</h2>
        <p className="text-gs-text-muted">{incoming.kind === 'video' ? t('call.incomingVideo') : t('call.incomingVoice')}</p>
      </div>
      <div className="flex items-center gap-16">
        <button onClick={decline} className="w-16 h-16 rounded-full bg-red-600 flex items-center justify-center text-white" aria-label={t('call.decline')}>
          <PhoneOff size={28} />
        </button>
        <button onClick={accept} className="w-16 h-16 rounded-full bg-green-600 flex items-center justify-center text-white" aria-label={t('call.accept')}>
          {incoming.kind === 'video' ? <Video size={28} /> : <Phone size={28} />}
        </button>
      </div>
    </div>
  )
}
