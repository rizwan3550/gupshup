'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'

// Phase 1: public STUN only, no TURN. Works same-network / favorable-NAT;
// calls across many real carrier NATs will fail to connect without a TURN
// relay -- that's a known limitation of this pass, not a bug, and adding a
// TURN provider is a separate cost/ops decision for later.
const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]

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
  const [micMuted, setMicMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  const localStreamRef = useRef<MediaStream | null>(null)
  const channelRef = useRef<RealtimeChannel | null>(null)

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
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' })
      } catch {
        if (!cancelled) setConnectionState('failed')
        return
      }
      if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return }
      localStreamRef.current = stream
      setLocalStream(stream)

      pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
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

  return { localStream, remoteStream, connectionState, micMuted, cameraOff, toggleMic, toggleCamera, hangup }
}
