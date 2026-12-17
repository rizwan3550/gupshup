'use client'
import { useEffect, useRef, useState } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Mic, MicOff, Video, VideoOff, Phone, PhoneOff, SwitchCamera, Volume2, Volume1 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { usePeerCall } from '@/lib/webrtc'
import { Avatar } from '@/components/Avatar'
import { LoadingDots } from '@/components/LoadingDots'
import { friendlyError } from '@/lib/errors'
import { setNativeSpeakerphone, resetNativeAudioRoute } from '@/lib/speakerPhone'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import type { TranslationKey } from '@/lib/i18n/translations'

interface CallRow {
  id: string
  group_id: string
  kind: 'voice' | 'video'
  status: string
  caller_portal_user_id: string | null
  caller_admin_user_id: string | null
  callee_portal_user_id: string | null
  callee_admin_user_id: string | null
}

const ENDED_STATUSES = new Set(['declined', 'ended', 'missed', 'failed'])

// Classic dual-tone ringback burst, repeated like a real phone ring while
// the caller waits -- the caller previously heard nothing at all here.
function playRingback(ctx: AudioContext) {
  const start = ctx.currentTime
  for (const offset of [0, 0.4]) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 440
    osc.type = 'sine'
    gain.gain.setValueAtTime(0, start + offset)
    gain.gain.linearRampToValueAtTime(0.2, start + offset + 0.02)
    gain.gain.linearRampToValueAtTime(0, start + offset + 0.38)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start + offset)
    osc.stop(start + offset + 0.4)
  }
}

function formatDuration(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function statusLabel(call: CallRow | null, isCaller: boolean, connectionState: string, t: (key: TranslationKey) => string) {
  if (!call) return ''
  if (call.status === 'ringing') return isCaller ? t('call.calling') : t('call.ringing')
  if (call.status === 'declined') return t('call.declined')
  if (call.status === 'missed') return t('call.notAnswered')
  if (call.status === 'ended') return t('call.ended')
  if (call.status === 'failed') return t('call.failed')
  if (call.status === 'accepted') {
    if (connectionState === 'failed') return t('call.connectionFailed')
    if (connectionState === 'connected') return null
    return t('call.connecting')
  }
  return null
}

export default function CallPage() {
  const supabase = createClient()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t } = useLanguage()
  const { callId } = useParams<{ callId: string }>()
  const { loading: userLoading, portalUserId, committeeAdminId } = useMyIdentity()
  const myId = portalUserId ?? committeeAdminId

  const [call, setCall] = useState<CallRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [otherName, setOtherName] = useState<string | null>(null)
  const [otherAvatarUrl, setOtherAvatarUrl] = useState<string | null>(null)
  const [duration, setDuration] = useState(0)
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null)
  const acceptedAtRef = useRef<number | null>(null)
  const endedRef = useRef(false)
  const autoActedRef = useRef(false)

  const isCaller = !!call && ((!!call.caller_portal_user_id && call.caller_portal_user_id === portalUserId) || (!!call.caller_admin_user_id && call.caller_admin_user_id === committeeAdminId))
  const peer = usePeerCall(call ? callId : '', myId ?? '', isCaller, call?.kind ?? 'voice')

  useEffect(() => {
    if (userLoading || !myId) return
    (async () => {
      console.log('[callDebug] call page mounted, fetching callId:', callId) // TEMP diagnostic
      const { data } = await supabase.from('calls').select('*').eq('id', callId).maybeSingle()
      console.log('[callDebug] call row fetched:', data) // TEMP diagnostic
      if (!data) { toast.error(t('call.notFound')); router.replace('/'); return }
      const row = data as CallRow
      setCall(row)
      const callerIsMe = (!!row.caller_portal_user_id && row.caller_portal_user_id === portalUserId) || (!!row.caller_admin_user_id && row.caller_admin_user_id === committeeAdminId)
      const otherPortal = callerIsMe ? row.callee_portal_user_id : row.caller_portal_user_id
      const otherAdmin = callerIsMe ? row.callee_admin_user_id : row.caller_admin_user_id
      const [{ data: name }, { data: avatar }] = await Promise.all([
        supabase.rpc('resolve_chat_sender_name', { p_sender_portal_user_id: otherPortal, p_sender_admin_user_id: otherAdmin }),
        supabase.rpc('resolve_chat_sender_avatar', { p_portal_user_id: otherPortal, p_admin_user_id: otherAdmin }),
      ])
      setOtherName((name as string | null) ?? 'Unknown')
      setOtherAvatarUrl((avatar as string | null) ?? null)
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, myId, callId])

  useEffect(() => {
    if (!callId) return
    const channel = supabase
      .channel(`call-status:${callId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${callId}` },
        (payload) => { setCall((cur) => cur ? { ...cur, ...(payload.new as Partial<CallRow>) } : cur) })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId])

  useEffect(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = peer.localStream
  }, [peer.localStream])
  useEffect(() => {
    // The remote audio track is always played through the dedicated
    // <audio> element below (retried on tap if autoplay is blocked), never
    // through the <video> element (which stays muted) -- otherwise a video
    // call would double up the audio, one playing and one silently blocked.
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = peer.remoteStream
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = peer.remoteStream
      if (peer.remoteStream) remoteAudioRef.current.play().catch(() => {})
    }
  }, [peer.remoteStream])

  // Switches the remote <audio> element's output device to match
  // peer.speakerOn (default on). setSinkId() isn't supported everywhere
  // (notably Safari/iOS) and even where it is, a WebView doesn't always
  // expose distinct "Speakerphone"/"Earpiece" entries -- this degrades to
  // a no-op rather than throwing, so audio still plays through whatever
  // the platform's own default route already is.
  useEffect(() => {
    const el = remoteAudioRef.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null
    if (!el || typeof el.setSinkId !== 'function') return
    ;(async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        const outputs = devices.filter((d) => d.kind === 'audiooutput')
        const match = outputs.find((d) => peer.speakerOn ? /speaker/i.test(d.label) : /earpiece|receiver/i.test(d.label))
        if (match) await el.setSinkId(match.deviceId)
        else if (peer.speakerOn) await el.setSinkId('default')
      } catch { /* unsupported here -- leave the platform default output alone */ }
    })()
  }, [peer.speakerOn, peer.remoteStream])

  // The real fix on Android: setSinkId() above only works on devices that
  // happen to expose distinctly labeled "Speaker"/"Earpiece" outputs, which
  // most real phones don't -- this native call is what actually flips
  // AudioManager's speakerphone state, independent of that. Reset back to
  // normal audio mode when leaving the call screen so it doesn't leak into
  // whatever the user does next (music, other calls, etc).
  // Re-applied on every connectionState change too, not just when the
  // user taps the button: Chromium's own AudioManagerAndroid switches the
  // audio route (earpiece vs speaker) to whatever IT thinks is right the
  // moment the actual WebRTC audio session comes up, which happens AFTER
  // this effect's first mount-time call -- so that first call was getting
  // silently overwritten moments later. Re-asserting it once the call is
  // actually connected wins the race.
  useEffect(() => {
    setNativeSpeakerphone(peer.speakerOn)
  }, [peer.speakerOn, peer.connectionState])
  useEffect(() => () => resetNativeAudioRoute(), [])

  // Autoplay with sound can be blocked in some WebView contexts even after
  // a user gesture a few async hops earlier (accept -> navigate -> peer
  // connect). Any tap anywhere on the call screen retries it for free.
  const retryRemoteAudio = () => { remoteAudioRef.current?.play().catch(() => {}) }

  useEffect(() => {
    if (call?.status === 'accepted' && !acceptedAtRef.current) acceptedAtRef.current = Date.now()
  }, [call?.status])

  useEffect(() => {
    if (call?.status !== 'accepted') return
    const iv = setInterval(() => {
      if (acceptedAtRef.current) setDuration(Math.floor((Date.now() - acceptedAtRef.current) / 1000))
    }, 1000)
    return () => clearInterval(iv)
  }, [call?.status])

  useEffect(() => {
    if (!isCaller || call?.status !== 'ringing') return
    const ctx = new AudioContext()
    // A fresh AudioContext can come up 'suspended' here even right after
    // the tap that started the call -- by the time this effect runs we're
    // a few async hops past that gesture (RPC round-trip, navigation,
    // mount), which is enough for some WebViews to not count it as "still
    // in the same user gesture" and block audio output until resumed.
    ctx.resume().catch(() => {})
    playRingback(ctx)
    const iv = setInterval(() => playRingback(ctx), 3000)
    return () => { clearInterval(iv); ctx.close() }
  }, [isCaller, call?.status])

  useEffect(() => {
    if (!call || endedRef.current) return
    if (ENDED_STATUSES.has(call.status) || peer.connectionState === 'ended') {
      endedRef.current = true
      const t = setTimeout(() => router.replace(`/chats/dm/${call.group_id}`), 1200)
      return () => clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call?.status, peer.connectionState])

  const handleEndCall = async () => {
    peer.hangup()
    if (call) await supabase.rpc('end_call', { p_call_id: call.id })
  }

  // Tapping Accept/Decline on the native incoming-call notification
  // (IncomingCallService, Android) lands directly here with
  // ?autoaccept=1/?autodecline=1 -- there's no IncomingCallListener
  // overlay in play when the app cold-boots from a killed state, so this
  // page has to be able to resolve the call by itself.
  useEffect(() => {
    console.log('[callDebug] autoaccept effect check:', { hasCall: !!call, isCaller, status: call?.status, autoActed: autoActedRef.current, autoaccept: searchParams.get('autoaccept'), autodecline: searchParams.get('autodecline') }) // TEMP diagnostic
    if (!call || isCaller || call.status !== 'ringing' || autoActedRef.current) return
    const autoAccept = searchParams.get('autoaccept') === '1'
    const autoDecline = searchParams.get('autodecline') === '1'
    if (!autoAccept && !autoDecline) return
    autoActedRef.current = true
    console.log('[callDebug] calling RPC:', autoAccept ? 'accept_call' : 'decline_call') // TEMP diagnostic
    supabase.rpc(autoAccept ? 'accept_call' : 'decline_call', { p_call_id: call.id }).then(({ error }) => {
      console.log('[callDebug] RPC result, error:', error) // TEMP diagnostic
      if (error) toast.error(friendlyError(error))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call, isCaller])

  const acceptIncoming = async () => {
    if (!call) return
    const { error } = await supabase.rpc('accept_call', { p_call_id: call.id })
    if (error) toast.error(friendlyError(error))
  }
  const declineIncoming = async () => {
    if (!call) return
    const { error } = await supabase.rpc('decline_call', { p_call_id: call.id })
    if (error) toast.error(friendlyError(error))
  }

  if (loading || userLoading || !call) {
    return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  }

  const label = peer.mediaError ?? statusLabel(call, isCaller, peer.connectionState, t)
  const isVideoCall = call.kind === 'video'
  const awaitingResponse = !isCaller && call.status === 'ringing'

  return (
    <div className="min-h-screen bg-gs-bg flex flex-col" onClick={retryRemoteAudio}>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={remoteAudioRef} autoPlay />
      <div className="flex-1 relative flex flex-col items-center justify-center gap-4 px-6">
        {isVideoCall && peer.remoteStream ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video ref={remoteVideoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover bg-black" />
        ) : (
          <>
            <Avatar url={otherAvatarUrl} name={otherName} size={120} />
            <h2 className="text-2xl font-bold text-gs-text">{otherName}</h2>
          </>
        )}
        {label && (
          <p className={`text-gs-text-muted ${isVideoCall && peer.remoteStream ? 'absolute top-6 left-1/2 -translate-x-1/2 bg-black/50 px-3 py-1 rounded-full text-white' : ''}`}>
            {label}
          </p>
        )}
        {call.status === 'accepted' && peer.connectionState === 'connected' && !label && (
          <p className={`font-sans text-sm ${isVideoCall && peer.remoteStream ? 'absolute top-6 left-1/2 -translate-x-1/2 bg-black/50 px-3 py-1 rounded-full text-white' : 'text-gs-text-muted'}`}>
            {formatDuration(duration)}
          </p>
        )}

        {isVideoCall && peer.localStream && (
          // Stays mounted even when the camera is toggled off -- it used to
          // be removed from the DOM entirely, which detached it from
          // peer.localStream; toggling back on remounted a brand new <video>
          // element whose srcObject was never re-assigned (the effect above
          // only re-runs when the *stream object* changes, not on remount),
          // so the preview came back as an empty paused player with the
          // browser's own play-button overlay instead of the live feed.
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video ref={localVideoRef} autoPlay playsInline muted className={`absolute bottom-24 end-4 w-28 h-40 object-cover rounded-xl border border-gs-border bg-black ${peer.cameraOff ? 'hidden' : ''}`} />
        )}
      </div>

      {awaitingResponse ? (
        <div className="flex items-center justify-center gap-16 pb-12 pt-4">
          <button onClick={declineIncoming} className="w-16 h-16 rounded-full bg-red-600 flex items-center justify-center text-white" aria-label={t('call.decline')}>
            <PhoneOff size={28} />
          </button>
          <button onClick={acceptIncoming} className="w-16 h-16 rounded-full bg-green-600 flex items-center justify-center text-white" aria-label={t('call.accept')}>
            {isVideoCall ? <Video size={28} /> : <Phone size={28} />}
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-6 pb-12 pt-4">
          <button
            onClick={peer.toggleMic}
            className={`w-14 h-14 rounded-full flex items-center justify-center text-white ${peer.micMuted ? 'bg-gs-surface-2' : 'bg-gs-surface-2/60'}`}
            aria-label={peer.micMuted ? t('chat.unmute') : t('chat.mute')}
          >
            {peer.micMuted ? <MicOff size={24} /> : <Mic size={24} />}
          </button>
          {isVideoCall && (
            <button
              onClick={peer.toggleCamera}
              className={`w-14 h-14 rounded-full flex items-center justify-center text-white ${peer.cameraOff ? 'bg-gs-surface-2' : 'bg-gs-surface-2/60'}`}
              aria-label={peer.cameraOff ? t('call.cameraOnAria') : t('call.cameraOffAria')}
            >
              {peer.cameraOff ? <VideoOff size={24} /> : <Video size={24} />}
            </button>
          )}
          {isVideoCall && peer.canSwitchCamera && !peer.cameraOff && (
            <button
              onClick={(e) => { e.stopPropagation(); peer.switchCamera() }}
              className="w-14 h-14 rounded-full flex items-center justify-center text-white bg-gs-surface-2/60"
              aria-label={t('call.switchCameraAria')}
            >
              <SwitchCamera size={24} />
            </button>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); peer.toggleSpeaker() }}
            className={`w-14 h-14 rounded-full flex items-center justify-center text-white ${peer.speakerOn ? 'bg-gs-surface-2' : 'bg-gs-surface-2/60'}`}
            aria-label={peer.speakerOn ? t('call.speakerOffAria') : t('call.speakerOnAria')}
          >
            {peer.speakerOn ? <Volume2 size={24} /> : <Volume1 size={24} />}
          </button>
          <button onClick={handleEndCall} className="w-16 h-16 rounded-full bg-red-600 flex items-center justify-center text-white" aria-label={t('call.endCallAria')}>
            <PhoneOff size={28} />
          </button>
        </div>
      )}
    </div>
  )
}
