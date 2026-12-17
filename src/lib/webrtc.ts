'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'

const STATIC_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]

// Metered's "credential" API key is scoped per-credential and explicitly
// documented as safe to use from front-end code (unlike their account-wide
// "secret" key, which must stay server-side) -- see
// https://www.metered.ca/docs/turn-rest-api/get-credential/. Free tier is
// 20GB/month of relayed TURN traffic. Without these two env vars set,
// calling falls back to STUN-only (same-network / favorable-NAT calls keep
// working; many real carrier NATs won't connect without a TURN relay).
async function fetchIceServers(): Promise<RTCIceServer[]> {
  const domain = process.env.NEXT_PUBLIC_METERED_TURN_DOMAIN
  const apiKey = process.env.NEXT_PUBLIC_METERED_TURN_API_KEY
  if (!domain || !apiKey) return STATIC_ICE_SERVERS
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4000)
    const res = await fetch(`https://${domain}/api/v1/turn/credentials?apiKey=${apiKey}`, { signal: controller.signal })
    clearTimeout(timeout)
    if (!res.ok) return STATIC_ICE_SERVERS
    const servers = (await res.json()) as RTCIceServer[]
    return Array.isArray(servers) && servers.length ? [...STATIC_ICE_SERVERS, ...servers] : STATIC_ICE_SERVERS
  } catch {
    return STATIC_ICE_SERVERS
  }
}

export type CallConnectionState = 'connecting' | 'connected' | 'failed' | 'ended'

interface JoinPayload { id: string }
interface SdpPayload { id: string; sdp: RTCSessionDescriptionInit }
interface IceCandidatePayload { id: string; candidate: RTCIceCandidateInit }

// Signaling (offer/answer/ICE) travels entirely over a Realtime Broadcast
// channel keyed by call id -- same transport the typing indicator already
// uses in ChatThread.tsx, just new event names, no new backend concept.
// Broadcast has no history for latecomers, so who-sends-the-offer can't be
// decided by "whoever subscribes first" -- both sides announce a 'join' on
// subscribe, and the caller only actually sends its offer once it has seen
// the callee's 'join', which works regardless of subscribe order.
export function usePeerCall(callId: string, myId: string, isCaller: boolean, kind: 'voice' | 'video') {
  const supabase = createClient()
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [connectionState, setConnectionState] = useState<CallConnectionState>('connecting')
  const [mediaError, setMediaError] = useState<string | null>(null)
  const [micMuted, setMicMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  const [canSwitchCamera, setCanSwitchCamera] = useState(false)
  // Mobile WebViews route call audio to the earpiece by default once a
  // mic-enabled getUserMedia stream is active (voice-communication audio
  // mode), not the loudspeaker -- there's no way to flip that from plain
  // web APIs, only HTMLMediaElement.setSinkId() to pick an output device
  // by id/label, which the call screen applies to the remote <audio>
  // element whenever this changes. Defaults to the loudspeaker since
  // that's what people actually expect tapping to call.
  const [speakerOn, setSpeakerOn] = useState(true)
  const localStreamRef = useRef<MediaStream | null>(null)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const facingModeRef = useRef<'user' | 'environment'>('user')

  useEffect(() => {
    if (!callId || !myId) return
    let cancelled = false
    let channel: RealtimeChannel | null = null
    let stream: MediaStream | null = null
    let pc: RTCPeerConnection | null = null
    let offerSent = false
    const pendingCandidates: RTCIceCandidateInit[] = []

    const sendOffer = async () => {
      if (offerSent || !pc || !channel) return
      offerSent = true
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      channel.send({ type: 'broadcast', event: 'offer', payload: { id: myId, sdp: offer } satisfies SdpPayload })
    }

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) supabase.realtime.setAuth(session.access_token)
    })

    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (cancelled) return
      if (session?.access_token) supabase.realtime.setAuth(session.access_token)

      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' ? { facingMode: 'user' } : false })
      } catch (err) {
        // getUserMedia used to fail silently here -- connectionState just
        // flipped to 'failed' with no indication of *why* (permission
        // denied vs. camera already in use vs. no camera present), which
        // made a report like "the camera just never opens" unreviewable.
        if (!cancelled) {
          const name = err instanceof DOMException ? err.name : 'UnknownError'
          setMediaError(
            name === 'NotAllowedError' ? 'Camera/microphone access was denied'
              : name === 'NotReadableError' ? 'Camera is already in use by another app'
              : name === 'NotFoundError' ? 'No camera found on this device'
              : `Could not access camera/microphone (${name})`
          )
          setConnectionState('failed')
        }
        return
      }
      if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return }
      localStreamRef.current = stream
      setLocalStream(stream)

      if (kind === 'video') {
        // Only offer the switch button when there's actually more than one
        // camera to switch to -- a laptop with a single front camera (no
        // "environment"/back camera) never shows it.
        navigator.mediaDevices.enumerateDevices().then((devices) => {
          if (!cancelled && devices.filter((d) => d.kind === 'videoinput').length > 1) setCanSwitchCamera(true)
        }).catch(() => {})
      }

      const iceServers = await fetchIceServers()
      if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return }
      pc = new RTCPeerConnection({ iceServers })
      pcRef.current = pc
      stream.getTracks().forEach((t) => pc!.addTrack(t, stream!))

      pc.ontrack = (e) => setRemoteStream(e.streams[0])
      pc.onconnectionstatechange = () => {
        if (!pc) return
        if (pc.connectionState === 'connected') setConnectionState('connected')
        else if (pc.connectionState === 'failed') setConnectionState('failed')
        else if (pc.connectionState === 'closed') setConnectionState('ended')
      }
      pc.onicecandidate = (e) => {
        if (e.candidate) channel?.send({ type: 'broadcast', event: 'ice-candidate', payload: { id: myId, candidate: e.candidate.toJSON() } satisfies IceCandidatePayload })
      }

      channel = supabase
        .channel(`call:${callId}`)
        .on('broadcast', { event: 'join' }, ({ payload }) => {
          const p = payload as JoinPayload
          if (p.id === myId) return
          if (isCaller) sendOffer()
        })
        .on('broadcast', { event: 'offer' }, async ({ payload }) => {
          const p = payload as SdpPayload
          if (p.id === myId || !pc) return
          await pc.setRemoteDescription(p.sdp)
          for (const c of pendingCandidates.splice(0)) await pc.addIceCandidate(c)
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          channel?.send({ type: 'broadcast', event: 'answer', payload: { id: myId, sdp: answer } satisfies SdpPayload })
        })
        .on('broadcast', { event: 'answer' }, async ({ payload }) => {
          const p = payload as SdpPayload
          if (p.id === myId || !pc || pc.signalingState !== 'have-local-offer') return
          await pc.setRemoteDescription(p.sdp)
          for (const c of pendingCandidates.splice(0)) await pc.addIceCandidate(c)
        })
        .on('broadcast', { event: 'ice-candidate' }, async ({ payload }) => {
          const p = payload as IceCandidatePayload
          if (p.id === myId || !pc) return
          if (pc.remoteDescription) await pc.addIceCandidate(p.candidate)
          else pendingCandidates.push(p.candidate)
        })
        .on('broadcast', { event: 'hangup' }, ({ payload }) => {
          const p = payload as JoinPayload
          if (p.id === myId) return
          setConnectionState('ended')
        })
        .subscribe((status) => {
          if (status !== 'SUBSCRIBED' || cancelled) return
          channelRef.current = channel
          channel?.send({ type: 'broadcast', event: 'join', payload: { id: myId } satisfies JoinPayload })
        })
    })()

    return () => {
      cancelled = true
      authListener.subscription.unsubscribe()
      stream?.getTracks().forEach((t) => t.stop())
      localStreamRef.current = null
      pc?.close()
      pcRef.current = null
      if (channel) supabase.removeChannel(channel)
      channelRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, myId, isCaller, kind])

  const toggleMic = useCallback(() => {
    setMicMuted((m) => {
      const next = !m
      localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !next })
      return next
    })
  }, [])

  const toggleCamera = useCallback(() => {
    setCameraOff((c) => {
      const next = !c
      localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !next })
      return next
    })
  }, [])

  const hangup = useCallback(() => {
    channelRef.current?.send({ type: 'broadcast', event: 'hangup', payload: { id: myId } satisfies JoinPayload })
  }, [myId])

  const toggleSpeaker = useCallback(() => setSpeakerOn((s) => !s), [])

  // Swaps the outgoing video track in place via replaceTrack() -- same
  // kind of track, so no SDP renegotiation needed, the other side just
  // starts receiving frames from the other camera. The local <video>
  // preview updates on its own too: it's bound to this same MediaStream
  // object, and a stream reflects added/removed tracks live.
  const switchCamera = useCallback(async () => {
    const pc = pcRef.current
    const current = localStreamRef.current
    if (!pc || !current) return
    const prevFacing = facingModeRef.current
    const nextFacing = prevFacing === 'user' ? 'environment' : 'user'
    const oldTrack = current.getVideoTracks()[0]
    // Stop (and detach) the old camera BEFORE requesting the new one.
    // Most real Android devices only allow one open camera capture
    // session at a time -- asking for the back camera while the front
    // one is still live throws NotReadableError on real hardware even
    // though it works fine on desktop/emulators, which is why this kept
    // silently staying on the front camera no matter what facingMode or
    // deviceId fallback was tried.
    if (oldTrack) { current.removeTrack(oldTrack); oldTrack.stop() }
    try {
      let newStream: MediaStream
      try {
        // 'exact' actually enforces the switch -- plain facingMode is only
        // a hint, and some Android WebViews silently keep returning the
        // same (front) camera for it, which read as "back camera doesn't
        // work" even though the call itself was fine.
        newStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: nextFacing } }, audio: false })
      } catch {
        // A handful of devices don't honor facingMode at all (throw
        // OverconstrainedError regardless of value). Fall back to an
        // explicit deviceId -- every camera reports a real label once
        // permission has already been granted once this session.
        const devices = await navigator.mediaDevices.enumerateDevices()
        const videoInputs = devices.filter((d) => d.kind === 'videoinput')
        const wantBack = nextFacing === 'environment'
        const candidate = videoInputs.find((d) => wantBack ? /back|rear|environment/i.test(d.label) : /front|user|face/i.test(d.label)) ?? videoInputs[0]
        if (!candidate) throw new Error('no other camera found')
        newStream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: candidate.deviceId } }, audio: false })
      }
      const newTrack = newStream.getVideoTracks()[0]
      if (!newTrack) throw new Error('no video track from new camera')
      const sender = pc.getSenders().find((s) => s.track === null || s.track?.kind === 'video')
      await sender?.replaceTrack(newTrack)
      current.addTrack(newTrack)
      facingModeRef.current = nextFacing
    } catch (e) {
      console.error('[usePeerCall] switchCamera failed', e)
      // We already stopped the old camera above -- without this, a failed
      // switch would leave the call with no outgoing video at all instead
      // of just not switching.
      try {
        const restored = await navigator.mediaDevices.getUserMedia({ video: { facingMode: prevFacing }, audio: false })
        const restoredTrack = restored.getVideoTracks()[0]
        if (restoredTrack) {
          const sender = pc.getSenders().find((s) => s.track === null || s.track?.kind === 'video')
          await sender?.replaceTrack(restoredTrack)
          current.addTrack(restoredTrack)
        }
      } catch (e2) {
        console.error('[usePeerCall] switchCamera restore failed', e2)
      }
    }
  }, [])

  return { localStream, remoteStream, connectionState, mediaError, micMuted, cameraOff, canSwitchCamera, speakerOn, toggleMic, toggleCamera, switchCamera, toggleSpeaker, hangup }
}
