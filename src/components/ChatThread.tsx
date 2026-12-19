'use client'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { Send, Trash2, ShieldOff, Users, X, Image as ImageIcon, Images, Mic, Square, CornerUpLeft, Check, CheckCheck, Copy, Forward, Clock, Bell, BellOff, Pencil, Search as SearchIcon, ChevronUp, ChevronDown, MoreVertical, Phone, Video, Download, Paperclip, FileText, MapPin, PlusCircle, Megaphone, BarChart2, ShoppingCart, Vote } from 'lucide-react'
import { PollBubble } from '@/components/PollBubble'
import { CreatePollModal } from '@/components/CreatePollModal'
import { MessageCard } from '@/components/MessageCard'
import { AttachOrderModal } from '@/components/AttachOrderModal'
import { toast } from 'sonner'
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch'
import { friendlyError } from '@/lib/errors'
import { Avatar } from '@/components/Avatar'
import { BackIcon } from '@/components/BackIcon'
import { ForwardModal, ForwardableMessage } from '@/components/ForwardModal'
import {
  getIdentityKeyPair, getMyDeviceId, prepareEncryptedSend, decryptMessageBody, decryptAttachmentBlob,
  reencryptBodyWithExistingKey, UNDECRYPTABLE_PLACEHOLDER,
} from '@/lib/e2ee'
import { shouldAutoDownload, type MediaCategory } from '@/lib/storagePrefs'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import type { TranslationKey } from '@/lib/i18n/translations'

interface Reaction { emoji: string; count: number; reacted_by_me: boolean }
interface MentionTag { id: string; name: string; avatar_url: string | null }
interface Message {
  id: string
  body: string
  created_at: string
  sender_portal_user_id: string | null
  sender_admin_user_id: string | null
  sender_name: string | null
  sender_avatar_url: string | null
  is_deleted: boolean
  reactions: Reaction[] | null
  kind: 'text' | 'image' | 'voice' | 'call' | 'file' | 'location' | 'poll' | 'card'
  attachment_path: string | null
  attachment_duration_seconds: number | null
  attachment_file_name: string | null
  attachment_file_size_bytes: number | null
  reply_to_message_id: string | null
  reply_to_body: string | null
  reply_to_sender_name: string | null
  reply_to_sender_avatar_url: string | null
  reply_to_kind: string | null
  reply_to_attachment_path: string | null
  seen: boolean
  mentions: MentionTag[] | null
  forwarded: boolean
  is_broadcast: boolean
  edited: boolean
  pending?: boolean
  localPreviewUrl?: string
  // End-to-end encryption (dm/custom chats only -- see src/lib/e2ee.ts).
  // Field names match get_chat_messages' columns directly, same
  // convention as reply_to_kind/attachment_file_name above. `body`/
  // `reply_to_body` hold the already-DECRYPTED plaintext by the time a
  // Message reaches the rest of this component; these fields exist only
  // so attachment bytes (fetched separately, lazily, by path) can be
  // decrypted too, and so editing can re-encrypt in place.
  encrypted?: boolean
  body_iv?: string | null
  attachment_iv?: string | null
  attachment_file_name_iv?: string | null
  my_wrapped_key?: string | null
  my_wrap_iv?: string | null
  sender_public_key_jwk?: JsonWebKey | null
  reply_to_encrypted?: boolean
  reply_to_body_iv?: string | null
  reply_to_attachment_iv?: string | null
  reply_to_my_wrapped_key?: string | null
  reply_to_my_wrap_iv?: string | null
  reply_to_sender_public_key_jwk?: JsonWebKey | null
}
interface MutedMember { key: string; portal_user_id: string | null; admin_user_id: string | null; name: string | null; reason: string | null }
interface MemberOption { id: string; name: string; is_portal: boolean; avatar_url: string | null }

// Lets a page that puts its own call/overflow icons in a header row (the
// DM thread) trigger ChatThread's search/media/mute/clear/export actions
// without duplicating the state and RPCs they depend on.
export interface ChatThreadHandle {
  openSearch: () => void
  openMedia: () => void
  openMuted: () => void
  muteThread: (duration: '8h' | '1week' | 'always') => void
  unmuteThread: () => void
  clearChat: () => void
  exportChat: () => void
}

function renderBody(body: string, mentions: MentionTag[] | null, mine: boolean, highlight?: string) {
  const names = (mentions ?? []).map((m) => m.name).filter(Boolean).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const mentionRe = names.length ? new RegExp(`(@(?:${names.join('|')}))`, 'g') : null
  const segments = mentionRe ? body.split(mentionRe) : [body]
  const highlightRe = highlight?.trim() ? new RegExp(`(${highlight.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi') : null

  return segments.map((seg, i) => {
    if (mentionRe && seg.startsWith('@') && names.some((n) => `@${n}` === seg)) {
      return <span key={i} className={`font-semibold ${mine ? 'text-white' : 'text-gs-primary'}`}>{seg}</span>
    }
    if (!highlightRe) return <span key={i}>{seg}</span>
    const hlParts = seg.split(highlightRe)
    return <span key={i}>{hlParts.map((p, j) => j % 2 === 1
      ? <mark key={j} className="bg-yellow-300/80 text-black rounded-sm px-0.5">{p}</mark>
      : p)}</span>
  })
}

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '🙏', '👏']
// The "+" on the quick-react row opens this full set -- WhatsApp's own
// reaction sheet. Not the whole Unicode emoji block, just a broad,
// commonly-used spread grouped loosely by theme.
const FULL_EMOJIS = [
  '👍', '👎', '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💔', '❣️', '💕', '💞', '💓',
  '😀', '😁', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😍', '🥰', '😘', '😋', '😜', '🤪',
  '🤔', '🤨', '😐', '😑', '😶', '🙄', '😏', '😣', '😥', '😮', '🤐', '😯', '😪', '😫', '🥱',
  '😴', '😌', '😛', '😒', '😓', '😔', '😕', '🙁', '☹️', '😖', '😞', '😟', '😤', '😢', '😭',
  '😦', '😧', '😨', '😩', '🤯', '😬', '😰', '😱', '🥵', '🥶', '😳', '🤪', '😵', '🥴', '😠',
  '😡', '🤬', '😷', '🤒', '🤕', '🤢', '🤮', '🥳', '🥺', '🤗', '🤭', '🫡', '🤫', '🫢', '🤥',
  '👏', '🙌', '👐', '🤲', '🙏', '🤝', '👋', '🤚', '✋', '🖐️', '👌', '🤌', '🤏', '✌️', '🤞',
  '🤟', '🤙', '👈', '👉', '👆', '👇', '☝️', '👍', '👎', '✊', '👊', '🤛', '🤜', '💪', '🦾',
  '🔥', '✨', '⭐', '🌟', '💫', '💯', '💢', '💥', '💦', '💨', '🎉', '🎊', '🎈', '🎁', '🏆',
  '🍎', '🍌', '🍉', '🍇', '🍕', '🍔', '🍟', '🌮', '🍩', '🍪', '☕', '🍵', '🍰', '🎂', '🍫',
  '⚽', '🏀', '🏏', '🎮', '🎧', '📷', '📱', '💻', '⌚', '🚗', '✈️', '🏠', '🌙', '☀️', '🌈',
]

// WhatsApp renders a short emoji-only message much larger with no bubble
// background. \p{Extended_Pictographic} covers emoji base characters;
// ️ (variation selector) and ‍ (ZWJ, for sequences like
// family/profession emoji) can follow each one.
const EMOJI_ONLY_RE = /^(?:\p{Extended_Pictographic}[️‍]*)+$/u
function isEmojiOnlyShort(text: string) {
  const stripped = text.trim().replace(/\s+/g, '')
  if (!stripped || !EMOJI_ONLY_RE.test(stripped)) return false
  const count = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(stripped)].length
  return count > 0 && count <= 6
}

function parseCallLog(body: string): { call_kind: 'voice' | 'video'; outcome: string; duration_seconds: number } | null {
  try {
    const parsed = JSON.parse(body)
    if (parsed && (parsed.call_kind === 'voice' || parsed.call_kind === 'video')) return parsed
  } catch { /* not a call-log body */ }
  return null
}
function parseLocation(body: string): { lat: number; lng: number } | null {
  try {
    const parsed = JSON.parse(body)
    if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') return parsed
  } catch { /* not a location body */ }
  return null
}
function formatCallOutcome(outcome: string, durationSeconds: number, t: (key: TranslationKey) => string) {
  if (outcome === 'declined') return t('chat.callDeclined')
  if (outcome === 'missed') return t('chat.callNoAnswer')
  const mins = Math.floor(durationSeconds / 60)
  const secs = durationSeconds % 60
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`
}
function formatFileSize(bytes: number | null) {
  if (bytes == null) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
// No Google Maps API key configured -- this plain search-URL form works
// without one and is the same trick already used for the public-site
// vehicle map links.
function mapsSearchUrl(lat: number, lng: number) {
  return `https://www.google.com/maps?q=${lat},${lng}`
}
function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}
function isMine(m: Message, myId: string) {
  return m.sender_portal_user_id === myId || m.sender_admin_user_id === myId
}
function extFor(file: File) {
  const fromName = file.name.split('.').pop()
  if (fromName && fromName.length <= 5) return fromName.toLowerCase()
  return file.type.split('/')[1] ?? 'bin'
}

// A dropped wifi/mobile-data connection mid-upload surfaces as a plain
// "failed to fetch" with no retry from the Supabase client itself. One
// automatic retry after a short pause covers the common transient blip
// instead of making the user notice the toast and tap attach again.
async function withUploadRetry<T>(attempt: () => Promise<T>): Promise<T> {
  try {
    return await attempt()
  } catch {
    await new Promise((r) => setTimeout(r, 1200))
    return attempt()
  }
}

// WhatsApp never uploads the original camera file -- it resizes and
// re-encodes first, which is most of why its photos "just appear" even
// on slow mobile data: a modern phone photo (3-8MB) shrinks to a few
// hundred KB with no visible quality loss at chat-bubble/full-screen
// size. We were uploading the original untouched, so the upload itself
// (not anything client-side) was the real source of the long wait.
async function compressImage(file: File): Promise<{ blob: Blob; ext: string }> {
  try {
    const bitmap = await createImageBitmap(file)
    const maxDim = 1600
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no 2d context')
    ctx.drawImage(bitmap, 0, 0, width, height)
    const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
    if (!blob || blob.size >= file.size) return { blob: file, ext: extFor(file) }
    return { blob, ext: 'jpg' }
  } catch {
    return { blob: file, ext: extFor(file) }
  }
}

// Keyed by storage path, not by the signed URL itself -- every remount
// (e.g. navigating back into this thread) used to call createSignedUrl()
// fresh and get a brand-new token in the query string every time. Same
// bytes, but a browser treats a different URL as a different resource, so
// every image/voice note visibly reloaded over the network on every visit
// instead of coming from cache. Reusing the same URL string for the same
// path for as long as its token is still valid lets the browser's own HTTP
// cache serve it instantly. This is a caching bug, not a "webpage vs
// native app" limitation -- a native build with this same logic would
// have the identical problem.
//
// A plain in-memory Map wasn't enough on its own: Android routinely kills
// a backgrounded WebView's whole process under memory pressure, which
// wipes every JS variable -- so revisiting a chat after the app was
// merely backgrounded (not force-closed) looked identical to a first
// visit again. localStorage survives that because it's written to disk,
// not just held in process memory; the in-memory Map on top of it is
// just a fast path within the same still-alive session.
const signedUrlMemCache = new Map<string, { url: string; expiresAt: number }>()
const SIGNED_URL_TTL_SECONDS = 3600
const SIGNED_URL_STORAGE_PREFIX = 'gs_media_url:'

function readSignedUrlCache(path: string): { url: string; expiresAt: number } | null {
  const mem = signedUrlMemCache.get(path)
  if (mem && mem.expiresAt > Date.now()) return mem
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(SIGNED_URL_STORAGE_PREFIX + path)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { url: string; expiresAt: number }
    if (parsed.expiresAt > Date.now()) { signedUrlMemCache.set(path, parsed); return parsed }
  } catch {
    // localStorage unavailable (private mode) or a corrupt entry -- fall through to a fresh fetch
  }
  return null
}

function writeSignedUrlCache(path: string, url: string, expiresAt: number) {
  const entry = { url, expiresAt }
  signedUrlMemCache.set(path, entry)
  if (typeof window === 'undefined') return
  try { window.localStorage.setItem(SIGNED_URL_STORAGE_PREFIX + path, JSON.stringify(entry)) } catch { /* ignore */ }
}

export interface AttachmentDecryptInfo {
  encrypted: boolean
  iv: string | null | undefined
  myWrappedKey: string | null | undefined
  myWrapIv: string | null | undefined
  senderPublicKeyJwk: JsonWebKey | null | undefined
}

// Decrypted attachment bytes become a blob: URL, which (unlike a signed
// URL) is only ever valid within this page's current JS session --
// never persisted to localStorage, only kept in memory for as long as
// the tab lives, since a reload gets a brand-new blob: URL anyway.
const decryptedBlobUrlMemCache = new Map<string, string>()

// Shared by every attachment-rendering component below: resolves a
// storage path to a usable <img src>/<audio src>/<a href> URL, either
// the plain signed URL (pre-encryption history) or -- for an encrypted
// attachment -- the signed URL's ciphertext bytes fetched and decrypted
// client-side into a local blob: URL.
// Once a gated attachment is tapped to download, it stays revealed for
// the rest of this page load -- re-gating it on the next scroll-past
// would be a worse experience than WhatsApp's own "stays downloaded
// once you've asked for it" behavior, and the signed URL / decrypted
// blob is already cached by path anyway.
const revealedPaths = new Set<string>()

function useAttachmentUrl(
  path: string, decrypt: AttachmentDecryptInfo, mediaCategory: MediaCategory | null = null,
): { url: string | null; error: string | null; retry: () => void; gated: boolean; reveal: () => void } {
  const supabase = createClient()
  const cacheKey = decrypt.encrypted ? `${path}:${decrypt.iv}` : path
  const [url, setUrl] = useState<string | null>(() =>
    decrypt.encrypted ? (decryptedBlobUrlMemCache.get(cacheKey) ?? null) : (readSignedUrlCache(path)?.url ?? null))
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [revealTick, setRevealTick] = useState(0)
  const gated = !!path && !!mediaCategory && !url && !revealedPaths.has(path) && !shouldAutoDownload(mediaCategory)
  const reveal = () => { revealedPaths.add(path); setRevealTick((t) => t + 1) }

  useEffect(() => {
    if (!path || gated) return
    const already = attempt === 0 && (decrypt.encrypted ? decryptedBlobUrlMemCache.get(cacheKey) : readSignedUrlCache(path)?.url)
    if (already) { setUrl(already); return }
    let cancelled = false
    setUrl(null)
    setError(null)
    ;(async () => {
      const { data, error: signErr } = await supabase.storage.from('chat_media').createSignedUrl(path, SIGNED_URL_TTL_SECONDS)
      if (cancelled) return
      if (signErr || !data?.signedUrl) { setError(signErr?.message ?? 'Could not load this attachment'); return }
      if (!decrypt.encrypted) {
        writeSignedUrlCache(path, data.signedUrl, Date.now() + (SIGNED_URL_TTL_SECONDS - 60) * 1000)
        setUrl(data.signedUrl)
        return
      }
      if (!decrypt.iv || !decrypt.myWrappedKey || !decrypt.myWrapIv || !decrypt.senderPublicKeyJwk) {
        setError(UNDECRYPTABLE_PLACEHOLDER)
        return
      }
      try {
        const resp = await fetch(data.signedUrl)
        const ciphertextBlob = await resp.blob()
        const { privateKey } = await getIdentityKeyPair(supabase)
        const plainBlob = await decryptAttachmentBlob(privateKey, ciphertextBlob, decrypt.iv, {
          wrappedKey: decrypt.myWrappedKey, wrapIv: decrypt.myWrapIv, senderPublicKeyJwk: decrypt.senderPublicKeyJwk,
        })
        if (cancelled) return
        if (!plainBlob) { setError(UNDECRYPTABLE_PLACEHOLDER); return }
        const blobUrl = URL.createObjectURL(plainBlob)
        decryptedBlobUrlMemCache.set(cacheKey, blobUrl)
        setUrl(blobUrl)
      } catch {
        if (!cancelled) setError('Could not load this attachment')
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, cacheKey, decrypt.encrypted, decrypt.iv, decrypt.myWrappedKey, decrypt.myWrapIv, attempt, gated, revealTick])

  return { url, error, retry: () => setAttempt((a) => a + 1), gated, reveal }
}

function AttachmentView({ path, kind, duration, onLoaded, localPreviewUrl, decrypt }: {
  path: string; kind: 'image' | 'voice'; duration: number | null; onLoaded?: () => void; localPreviewUrl?: string; decrypt: AttachmentDecryptInfo
}) {
  const { t } = useLanguage()
  const { url, error: loadError, retry, gated, reveal } = useAttachmentUrl(path, decrypt, kind === 'image' ? 'photos' : 'voice')
  const [playbackError, setPlaybackError] = useState<string | null>(null)
  const error = loadError ?? playbackError
  const [fullscreen, setFullscreen] = useState(false)

  if (!path && localPreviewUrl) {
    return kind === 'image' ? (
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={localPreviewUrl} alt="" className="max-w-[240px] max-h-[320px] rounded-lg object-cover opacity-70" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-white/80 border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    ) : (
      <div className="flex items-center gap-2">
        <audio controls src={localPreviewUrl} className="h-9 opacity-70" style={{ maxWidth: 220 }} />
        {duration != null && <span className="text-[11px] text-gs-text-muted font-sans">{Math.round(duration)}s</span>}
      </div>
    )
  }
  if (gated) {
    return (
      <button onClick={reveal} className="w-40 h-28 flex flex-col items-center justify-center gap-1.5 bg-gs-surface-2 rounded-lg cursor-pointer">
        <Download size={20} className="text-gs-text-muted" />
        <span className="text-[11.5px] font-sans text-gs-text-muted">{t('chat.tapToDownload')}</span>
      </button>
    )
  }
  if (error) {
    return (
      <div className="w-40 flex flex-col items-center gap-1.5 bg-gs-surface-2 rounded-lg p-3">
        <p className="text-[11.5px] text-gs-text-muted font-sans text-center">{error === UNDECRYPTABLE_PLACEHOLDER ? error : t('chat.couldntLoad')}</p>
        {error !== UNDECRYPTABLE_PLACEHOLDER && <button onClick={() => { setPlaybackError(null); retry() }} className="text-[11.5px] font-sans font-semibold text-gs-primary cursor-pointer">{t('chat.retry')}</button>}
      </div>
    )
  }
  if (!url) return <div className="w-40 h-28 bg-gs-surface-2 rounded-lg animate-pulse" />
  if (kind === 'image') {
    return (
      <>
        <img
          src={url}
          alt=""
          onLoad={onLoaded}
          onClick={() => setFullscreen(true)}
          onError={() => { console.error('[AttachmentView] image failed to load', url); setPlaybackError('Could not load this image') }}
          className="max-w-[240px] max-h-[320px] rounded-lg object-cover cursor-pointer"
        />
        {fullscreen && (
          <div className="fixed inset-0 bg-black/90 z-[200]">
            <TransformWrapper initialScale={1} minScale={1} maxScale={4} doubleClick={{ mode: 'toggle' }} centerOnInit>
              <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <img src={url} alt="" className="max-w-full max-h-full object-contain" />
              </TransformComponent>
            </TransformWrapper>
            <button onClick={() => setFullscreen(false)} className="absolute top-4 end-4 text-white/90 hover:text-white cursor-pointer z-10" title="Close"><X size={28} /></button>
          </div>
        )}
      </>
    )
  }
  return (
    <div className="flex items-center gap-2">
      <audio
        controls
        src={url}
        className="h-9"
        style={{ maxWidth: 220 }}
        onError={() => { console.error('[AttachmentView] audio failed to load', url); setPlaybackError('Could not load this voice message') }}
      />
      {duration != null && <span className="text-[11px] text-gs-text-muted font-sans">{Math.round(duration)}s</span>}
    </div>
  )
}

// A compact tile/row for the "Media, links and docs" gallery -- reuses
// the same localStorage-backed cache AttachmentView writes to, so an
// image already visible in the thread opens here instantly instead of
// re-fetching.
function MediaThumb({ path, kind, duration, decrypt }: { path: string; kind: 'image' | 'voice'; duration: number | null; decrypt: AttachmentDecryptInfo }) {
  const { url, gated, reveal } = useAttachmentUrl(path, decrypt, kind === 'image' ? 'photos' : 'voice')
  const [fullscreen, setFullscreen] = useState(false)

  if (gated) {
    return (
      <button
        onClick={reveal}
        className={`flex flex-col items-center justify-center gap-1 bg-gs-surface-2 rounded-lg cursor-pointer ${kind === 'image' ? 'w-full aspect-square' : 'w-full h-12'}`}
      >
        <Download size={16} className="text-gs-text-muted" />
      </button>
    )
  }
  if (!url) return <div className={kind === 'image' ? 'w-full aspect-square bg-gs-surface-2 rounded-lg animate-pulse' : 'w-full h-12 bg-gs-surface-2 rounded-lg animate-pulse'} />

  if (kind === 'voice') {
    return (
      <div className="flex items-center gap-2 bg-gs-surface-2 rounded-lg px-3 py-2">
        <audio controls src={url} className="h-9 flex-1" style={{ minWidth: 0 }} />
        {duration != null && <span className="text-[11px] text-gs-text-muted font-sans shrink-0">{Math.round(duration)}s</span>}
      </div>
    )
  }

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" onClick={() => setFullscreen(true)} className="w-full aspect-square object-cover rounded-lg cursor-pointer" />
      {fullscreen && (
        <div className="fixed inset-0 bg-black/90 z-[210] flex items-center justify-center" onClick={() => setFullscreen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" className="max-w-full max-h-full object-contain" />
          <button onClick={() => setFullscreen(false)} className="absolute top-4 end-4 text-white/90 hover:text-white cursor-pointer z-10" title="Close"><X size={28} /></button>
        </div>
      )}
    </>
  )
}

// Small image preview for a reply-quote -- WhatsApp shows the actual
// thumbnail of the photo being replied to, not just "Photo" as text.
function ReplyThumb({ path, decrypt }: { path: string; decrypt: AttachmentDecryptInfo }) {
  const { url } = useAttachmentUrl(path, decrypt)
  if (!url) return <div className="w-9 h-9 rounded-md bg-gs-surface-2 animate-pulse shrink-0" />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" className="w-9 h-9 rounded-md object-cover shrink-0" />
}

function FileBubble({ path, fileName, fileSizeBytes, mine, time, decrypt }: {
  path: string; fileName: string | null; fileSizeBytes: number | null; mine: boolean; time: string; decrypt: AttachmentDecryptInfo
}) {
  const { t } = useLanguage()
  const { url, gated, reveal } = useAttachmentUrl(path, decrypt, 'documents')

  return (
    <a
      href={url ?? undefined}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => { e.stopPropagation(); if (gated) { e.preventDefault(); reveal() } else if (!url) e.preventDefault() }}
      className="flex items-center gap-2.5 min-w-[180px] cursor-pointer"
    >
      <span className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${mine ? 'bg-white/15' : 'bg-gs-bg'}`}>
        {gated ? <Download size={18} /> : <FileText size={20} />}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block truncate text-[14.5px] font-medium">{fileName ?? t('chat.document')}</span>
        <span className={`block text-[11px] ${mine ? 'text-white/70' : 'text-gs-text-muted'}`}>{gated ? t('chat.tapToDownload') : formatFileSize(fileSizeBytes)}</span>
      </span>
      {time && <span className={`shrink-0 text-[10px] select-none self-end ${mine ? 'text-white/60' : 'text-gs-text-muted'}`} dir="ltr">{time}</span>}
    </a>
  )
}

// Ported from dhab-pari's src/components/chat/ChatThread.tsx — same
// backend (chat_groups/chat_messages/RPCs), same component, now rendered
// from GupShup's own UI shell instead of the portal/admin dashboards.
const ChatThread = forwardRef<ChatThreadHandle, {
  groupId: string
  groupKind: 'general' | 'committee' | 'dm' | 'custom'
  myId: string | null
  canModerate: boolean
  canPost?: boolean
  noPostMessage?: string
  hideOverflowTrigger?: boolean
  showSenderHeader?: boolean
  onMutedChange?: (muted: boolean) => void
  accentBg: string
  placeholder: string
  emptyText: string
}>(function ChatThread({
  groupId, groupKind, myId, canModerate, canPost = true, noPostMessage, hideOverflowTrigger, showSenderHeader = true, onMutedChange, accentBg, placeholder, emptyText,
}, ref) {
  const supabase = createClient()
  const { t } = useLanguage()
  const [messages, setMessages] = useState<Message[]>([])
  // Lets the realtime UPDATE handler (an edit) read the current message's
  // already-unwrapped key material synchronously, without needing
  // `messages` itself in its effect's dependency array (that would tear
  // down and resubscribe the whole channel on every message change).
  const messagesRef = useRef<Message[]>([])
  useEffect(() => { messagesRef.current = messages }, [messages])
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [pickerFor, setPickerFor] = useState<string | null>(null)
  const [fullEmojiOpen, setFullEmojiOpen] = useState(false)
  const [showMuted, setShowMuted] = useState(false)
  const [muted, setMuted] = useState<MutedMember[]>([])
  const [mediaOpen, setMediaOpen] = useState(false)
  const [mediaLoading, setMediaLoading] = useState(false)
  interface MediaItem {
    id: string; kind: 'image' | 'voice' | 'file'; attachment_path: string; attachment_duration_seconds: number | null
    attachment_file_name: string | null; attachment_file_size_bytes: number | null
    encrypted: boolean; attachment_iv: string | null; attachment_file_name_iv: string | null
    chat_message_keys: { wrapped_key: string; wrap_iv: string; sender_public_key_jwk: JsonWebKey }[]
  }
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([])
  const mediaItemDecrypt = (m: MediaItem): AttachmentDecryptInfo => {
    const key = m.chat_message_keys[0]
    return { encrypted: m.encrypted, iv: m.attachment_iv, myWrappedKey: key?.wrapped_key, myWrapIv: key?.wrap_iv, senderPublicKeyJwk: key?.sender_public_key_jwk }
  }
  const [replyingTo, setReplyingTo] = useState<Message | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [mentionResults, setMentionResults] = useState<MemberOption[]>([])
  const [pendingMentions, setPendingMentions] = useState<(MemberOption)[]>([])
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showForwardModal, setShowForwardModal] = useState(false)
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressFiredRef = useRef(false)
  const [threadMuted, setThreadMuted] = useState(false)
  const [overflowOpen, setOverflowOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchMatchIndex, setSearchMatchIndex] = useState(0)
  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const [typingIds, setTypingIds] = useState<Set<string>>(new Set())
  const typingTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const channelRef = useRef<RealtimeChannel | null>(null)
  const lastTypingSentRef = useRef(0)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const documentInputRef = useRef<HTMLInputElement>(null)
  const [attachMenuOpen, setAttachMenuOpen] = useState(false)
  const [showCreatePoll, setShowCreatePoll] = useState(false)
  const [showCreateCommitteeVote, setShowCreateCommitteeVote] = useState(false)
  const [showAttachOrder, setShowAttachOrder] = useState(false)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const recordedChunksRef = useRef<Blob[]>([])
  const recordStartRef = useRef<number>(0)

  // Decryption happens once, right here, immediately after fetching --
  // every other place in this component (search, export, reply preview,
  // the composer's "replying to" bar) just reads `body` on an already-
  // loaded Message and works completely unchanged, because by the time
  // any of that code runs, `body` is already plaintext.
  const decryptLoadedMessages = async (rows: Message[]): Promise<Message[]> => {
    if (!rows.some((r) => r.encrypted || r.reply_to_encrypted)) return rows
    const { privateKey } = await getIdentityKeyPair(supabase)
    return Promise.all(rows.map(async (r) => {
      let body = r.body
      let reply_to_body = r.reply_to_body
      let attachment_file_name = r.attachment_file_name
      if (r.encrypted) {
        body = await decryptMessageBody(privateKey, {
          body: r.body, encrypted: true, body_iv: r.body_iv ?? null,
          my_wrapped_key: r.my_wrapped_key ?? null, my_wrap_iv: r.my_wrap_iv ?? null, sender_public_key_jwk: r.sender_public_key_jwk ?? null,
        })
        // Same content key as the body -- decryptMessageBody is really
        // just "decrypt this ciphertext string with this key material",
        // reused here for the file name so FileBubble/MediaThumb only
        // ever need to deal with the attachment BYTES, not a second
        // decrypt step of their own.
        if (attachment_file_name && r.attachment_file_name_iv) {
          attachment_file_name = await decryptMessageBody(privateKey, {
            body: attachment_file_name, encrypted: true, body_iv: r.attachment_file_name_iv,
            my_wrapped_key: r.my_wrapped_key ?? null, my_wrap_iv: r.my_wrap_iv ?? null, sender_public_key_jwk: r.sender_public_key_jwk ?? null,
          })
        }
      }
      if (r.reply_to_encrypted && reply_to_body != null) {
        reply_to_body = await decryptMessageBody(privateKey, {
          body: reply_to_body, encrypted: true, body_iv: r.reply_to_body_iv ?? null,
          my_wrapped_key: r.reply_to_my_wrapped_key ?? null, my_wrap_iv: r.reply_to_my_wrap_iv ?? null,
          sender_public_key_jwk: r.reply_to_sender_public_key_jwk ?? null,
        })
      }
      return { ...r, body, reply_to_body, attachment_file_name }
    }))
  }

  const loadMessages = async () => {
    const myDeviceId = await getMyDeviceId()
    const { data } = await supabase.rpc('get_chat_messages', { p_group_id: groupId, p_my_device_id: myDeviceId })
    setMessages(await decryptLoadedMessages((data ?? []) as Message[]))
  }

  // Only actually marks the thread read while the tab/window is in the
  // foreground -- a backgrounded or minimized browser tab still receives
  // Realtime INSERT events and was marking every message read the instant
  // it arrived, regardless of whether anyone was actually looking at it,
  // which is why blue ticks showed up for messages nobody had seen yet.
  const markThreadRead = () => {
    if (canPost && document.visibilityState === 'visible') {
      supabase.rpc('mark_chat_read', { p_thread_type: 'chat_group', p_thread_ref_id: groupId }).then(() => {})
    }
  }

  useEffect(() => {
    loadMessages().then(() => setLoading(false))
    // supabase-js query/RPC builders are lazy thenables -- the request is
    // only actually sent once something awaits or .then()s them. This was
    // a bare expression statement with neither, so it built the request
    // and threw it away: mark_chat_read has never once fired in
    // production, which is also why unread badges never cleared for
    // anyone, not just why read receipts didn't turn blue.
    markThreadRead()
    supabase.rpc('chat_thread_muted_for_me', { p_group_id: groupId }).then(({ data }) => setThreadMuted(!!data))
    // Catches up any messages that arrived while this tab was backgrounded
    // -- coming back to a chat that's already open should mark it read
    // without needing a brand new message to trigger it.
    const onVisible = () => markThreadRead()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId])

  const muteThread = async (duration: '8h' | '1week' | 'always') => {
    const { error } = await supabase.rpc('mute_chat_thread', { p_group_id: groupId, p_duration: duration })
    if (error) { toast.error(friendlyError(error)); return }
    setThreadMuted(true)
    toast.success(t('chat.notifMutedToast'))
  }
  const unmuteThread = async () => {
    const { error } = await supabase.rpc('unmute_chat_thread', { p_group_id: groupId })
    if (error) { toast.error(friendlyError(error)); return }
    setThreadMuted(false)
    toast.success(t('chat.notifUnmutedToast'))
  }

  const clearChat = async () => {
    if (!window.confirm(t('chat.clearChatConfirm'))) return
    const { error } = await supabase.rpc('clear_chat_thread', { p_group_id: groupId })
    if (error) { toast.error(friendlyError(error)); return }
    await loadMessages()
    toast.success(t('chat.chatClearedToast'))
  }

  const exportChat = async () => {
    const lines = messages.map((m) => {
      const when = new Date(m.created_at).toLocaleString('en-US')
      const who = m.sender_name ?? 'Unknown'
      if (m.is_deleted) return `[${when}] ${who}: [message deleted]`
      if (m.kind === 'call') {
        const call = parseCallLog(m.body)
        return `[${when}] ${who}: ${call ? `${call.call_kind === 'video' ? 'Video' : 'Voice'} call -- ${formatCallOutcome(call.outcome, call.duration_seconds, t)}` : 'Call'}`
      }
      if (m.kind === 'image') return `[${when}] ${who}: [photo]${m.body ? ' ' + m.body : ''}`
      if (m.kind === 'voice') return `[${when}] ${who}: [voice message]`
      if (m.kind === 'file') return `[${when}] ${who}: [document: ${m.attachment_file_name ?? 'file'}]`
      if (m.kind === 'location') {
        const loc = parseLocation(m.body)
        return `[${when}] ${who}: [location]${loc ? ' ' + mapsSearchUrl(loc.lat, loc.lng) : ''}`
      }
      return `[${when}] ${who}: ${m.body}`
    })
    const text = lines.join('\n')
    const file = new File([text], `gupshup-chat-${groupId}.txt`, { type: 'text/plain' })
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Chat export' })
        return
      }
    } catch { /* user cancelled the share sheet, or sharing isn't actually usable here -- fall through */ }
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  useEffect(() => {
    let cancelled = false
    let channel: RealtimeChannel | null = null;

    // GupShup reads its session from a cookie the main dhab-pari portal
    // already set (shared .dhabpari.com domain). supabase-js's own
    // automatic Realtime-auth wiring only reliably covers a session this
    // client itself established at sign-in, so the initial token is set
    // explicitly below -- but a cookie-restored session can sit open for
    // hours, and the access token expires (1hr default) long before the
    // tab is closed. Without re-arming it on every refresh, Realtime kept
    // authorizing postgres_changes broadcasts against an increasingly
    // stale token: the channel still reported SUBSCRIBED (that handshake
    // only happens once, while the token was still fresh), but every
    // event arriving afterward silently failed its RLS check and never
    // reached the client -- exactly why this worked right after sign-in
    // and stopped working later in the same session.
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) supabase.realtime.setAuth(session.access_token)
    });

    (async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (cancelled) return
      if (session?.access_token) supabase.realtime.setAuth(session.access_token)

      channel = supabase
        .channel(`chat-thread:${groupId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `group_id=eq.${groupId}` },
          () => { loadMessages(); markThreadRead() })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `group_id=eq.${groupId}` },
          async (payload) => {
            const row = payload.new as { id: string; body: string; body_iv: string | null; encrypted: boolean; deleted_at: string | null; edited_at: string | null }
            // An edit's realtime payload only carries chat_messages' own
            // columns (new ciphertext + nonce), not the chat_message_keys
            // join -- reuse the key material already sitting on the
            // in-memory message (edits never change the content key).
            let body = row.body
            if (row.encrypted) {
              const existing = messagesRef.current.find((m) => m.id === row.id)
              if (existing?.my_wrapped_key && existing.my_wrap_iv && existing.sender_public_key_jwk) {
                const { privateKey } = await getIdentityKeyPair(supabase)
                body = await decryptMessageBody(privateKey, {
                  body: row.body, encrypted: true, body_iv: row.body_iv ?? null,
                  my_wrapped_key: existing.my_wrapped_key ?? null, my_wrap_iv: existing.my_wrap_iv ?? null, sender_public_key_jwk: existing.sender_public_key_jwk ?? null,
                })
              } else {
                body = UNDECRYPTABLE_PLACEHOLDER
              }
            }
            setMessages((cur) => cur.map((m) => m.id === row.id ? { ...m, body, body_iv: row.body_iv, is_deleted: !!row.deleted_at, edited: !!row.edited_at } : m))
          })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reactions' }, () => { loadMessages() })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_read_marks', filter: `thread_ref_id=eq.${groupId}` }, () => { loadMessages() })
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          const id = (payload as { id?: string })?.id
          if (!id || id === myId) return
          setTypingIds((cur) => new Set(cur).add(id))
          const timeouts = typingTimeoutsRef.current
          const existing = timeouts.get(id)
          if (existing) clearTimeout(existing)
          // No explicit "stopped typing" broadcast -- each typing event
          // just refreshes a 3s expiry, same idea WhatsApp's own
          // ephemeral typing signal uses, so a dropped final event
          // (tab closed, network blip) can't leave the indicator stuck.
          timeouts.set(id, setTimeout(() => {
            setTypingIds((cur) => { const next = new Set(cur); next.delete(id); return next })
            timeouts.delete(id)
          }, 3000))
        })
        .subscribe()
      channelRef.current = channel
    })()

    // dhab-pari's own "live" screens (useRealtimeRefresh.ts,
    // useBookingLiveStatus.ts) never trust postgres_changes delivery
    // alone -- every one of them pairs it with a poll fallback for
    // exactly this kind of silent Realtime failure. Chat gets the same
    // safety net: a message shows up within a few seconds even if the
    // websocket/auth-refresh race above still drops an event.
    const pollIv = setInterval(() => loadMessages(), 5000)

    return () => {
      cancelled = true; authListener.subscription.unsubscribe(); clearInterval(pollIv)
      if (channel) supabase.removeChannel(channel)
      channelRef.current = null
      typingTimeoutsRef.current.forEach((t) => clearTimeout(t))
      typingTimeoutsRef.current.clear()
      setTypingIds(new Set())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages.length])

  // Shared by send() (text) and the image/voice pickers below: builds the
  // locally-echoed bubble so something appears the instant the user acts,
  // not once a Realtime round trip + a second get_chat_messages() reload
  // comes back (that gap is what read as "WhatsApp is instant, ours isn't").
  const buildOptimisticMessage = (
    tempId: string, kind: Message['kind'], body: string, attachmentPath: string | null, durationSeconds: number | null,
    replyMsg: Message | null, localPreviewUrl?: string, fileName?: string | null, fileSizeBytes?: number | null,
  ): Message => {
    const priorMine = [...messages].reverse().find((mm) => myId != null && isMine(mm, myId))
    return {
      id: tempId, body, created_at: new Date().toISOString(),
      sender_portal_user_id: priorMine?.sender_portal_user_id ?? null,
      sender_admin_user_id: priorMine?.sender_admin_user_id ?? null,
      sender_name: priorMine?.sender_name ?? null, sender_avatar_url: priorMine?.sender_avatar_url ?? null,
      is_deleted: false, reactions: [], kind, attachment_path: attachmentPath, attachment_duration_seconds: durationSeconds,
      attachment_file_name: fileName ?? null, attachment_file_size_bytes: fileSizeBytes ?? null,
      reply_to_message_id: replyMsg?.id ?? null, reply_to_body: replyMsg?.body ?? null,
      reply_to_sender_name: replyMsg?.sender_name ?? null, reply_to_sender_avatar_url: replyMsg?.sender_avatar_url ?? null,
      reply_to_kind: replyMsg?.kind ?? null, reply_to_attachment_path: replyMsg?.attachment_path ?? null,
      seen: false, mentions: null, forwarded: false, is_broadcast: false, edited: false, pending: true, localPreviewUrl,
    }
  }

  // `existingTempId` lets a caller (onImageChosen / the voice recorder)
  // echo its own optimistic bubble -- with a local blob preview -- the
  // moment the file is ready, well before the upload finishes, instead of
  // waiting for send() to create one only after attachmentPath exists.
  // `bodyOverride` lets a caller supply the message body directly (e.g.
  // shareLocation's lat/lng JSON) instead of whatever's in the composer.
  // `attachment` is handed the ORIGINAL plaintext blob -- send() owns
  // both the encryption decision and the storage upload, since an
  // encrypted attachment's bytes and its caption/body text share one
  // content key and must be prepared together.
  const send = async (
    kind: 'text' | 'image' | 'voice' | 'file' | 'location' = 'text',
    attachment: { blob: Blob; ext: string; contentType: string; fileName: string | null; sizeBytes: number } | null = null,
    durationSeconds: number | null = null,
    existingTempId?: string, bodyOverride?: string,
  ) => {
    if (kind === 'text' && !body.trim()) return
    if (sending) return
    setSending(true)
    const text = bodyOverride ?? body.trim()
    const replyMsg = replyingTo
    const mentionedPortalIds = pendingMentions.filter((m) => m.is_portal).map((m) => m.id)
    const mentionedAdminIds = pendingMentions.filter((m) => !m.is_portal).map((m) => m.id)
    setBody('')
    setReplyingTo(null)
    setPendingMentions([])
    setMentionQuery(null)

    const tempId = existingTempId ?? `pending-${crypto.randomUUID()}`
    if (!existingTempId) {
      setMessages((cur) => [...cur, buildOptimisticMessage(tempId, kind, text, null, durationSeconds, replyMsg, undefined, attachment?.fileName, attachment?.sizeBytes)])
    }

    try {
      const prepared = await prepareEncryptedSend(
        supabase, groupId, groupKind, text,
        attachment ? { blob: attachment.blob, fileName: attachment.fileName } : undefined,
      )

      let attachmentPath: string | null = null
      if (attachment) {
        attachmentPath = `${groupId}/${crypto.randomUUID()}.${attachment.ext}`
        await withUploadRetry(async () => {
          const { error: upErr } = await supabase.storage.from('chat_media').upload(
            attachmentPath!, prepared.attachmentBlob ?? attachment.blob,
            { contentType: prepared.encrypted ? 'application/octet-stream' : attachment.contentType },
          )
          if (upErr) throw upErr
        })
      }

      if (prepared.encrypted) {
        const { error } = await supabase.rpc('post_encrypted_chat_message', {
          p_group_id: groupId, p_body_ciphertext: prepared.bodyCiphertext, p_body_iv: prepared.bodyIv,
          p_recipient_keys: prepared.recipientKeys, p_reply_to_message_id: replyMsg?.id ?? null,
          p_kind: kind, p_attachment_path: attachmentPath, p_attachment_iv: prepared.attachmentIv ?? null,
          p_attachment_duration_seconds: durationSeconds,
          p_attachment_file_name_ciphertext: prepared.fileNameCiphertext ?? null, p_attachment_file_name_iv: prepared.fileNameIv ?? null,
          p_attachment_file_size_bytes: attachment?.sizeBytes ?? null,
          p_mentioned_portal_ids: mentionedPortalIds.length ? mentionedPortalIds : null,
          p_mentioned_admin_ids: mentionedAdminIds.length ? mentionedAdminIds : null,
        })
        if (error) throw error
      } else {
        const { error } = await supabase.rpc('post_community_chat_message', {
          p_group_id: groupId, p_body: text, p_reply_to_message_id: replyMsg?.id ?? null,
          p_kind: kind, p_attachment_path: attachmentPath, p_attachment_duration_seconds: durationSeconds,
          p_mentioned_portal_ids: mentionedPortalIds.length ? mentionedPortalIds : null,
          p_mentioned_admin_ids: mentionedAdminIds.length ? mentionedAdminIds : null,
          p_attachment_file_name: attachment?.fileName ?? null, p_attachment_file_size_bytes: attachment?.sizeBytes ?? null,
        })
        if (error) throw error
      }
      loadMessages()
    } catch (e) {
      toast.error(friendlyError(e))
      setMessages((cur) => cur.filter((m) => m.id !== tempId))
      if (kind === 'text') setBody(text)
    } finally {
      setSending(false)
    }
  }

  const submitEdit = async () => {
    const id = editingId
    const text = body.trim()
    const original = messages.find((m) => m.id === id)
    if (!id || !text || !original || sending) return
    setSending(true)
    try {
      if (original.encrypted) {
        const { privateKey } = await getIdentityKeyPair(supabase)
        if (!original.my_wrapped_key || !original.my_wrap_iv || !original.sender_public_key_jwk) throw new Error(UNDECRYPTABLE_PLACEHOLDER)
        const reenc = await reencryptBodyWithExistingKey(privateKey, {
          wrappedKey: original.my_wrapped_key, wrapIv: original.my_wrap_iv, senderPublicKeyJwk: original.sender_public_key_jwk,
        }, text)
        if (!reenc) throw new Error('Could not re-encrypt this message')
        const { error } = await supabase.rpc('edit_encrypted_chat_message', { p_message_id: id, p_new_body_ciphertext: reenc.bodyCiphertext, p_new_body_iv: reenc.bodyIv })
        if (error) throw error
      } else {
        const { error } = await supabase.rpc('edit_chat_message', { p_message_id: id, p_new_body: text })
        if (error) throw error
      }
      setMessages((cur) => cur.map((m) => m.id === id ? { ...m, body: text, edited: true } : m))
      setEditingId(null)
      setBody('')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setSending(false)
    }
  }

  useEffect(() => {
    if (mentionQuery === null) { setMentionResults([]); return }
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('search_chat_members', { p_group_id: groupId, p_query: mentionQuery })
      setMentionResults((data ?? []) as MemberOption[])
    }, 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mentionQuery, groupId])

  const onBodyChange = (val: string) => {
    setBody(val)
    const match = val.match(/@(\w*)$/)
    setMentionQuery(match ? match[1] : null)
    if (val.trim() && myId != null) {
      const now = Date.now()
      if (now - lastTypingSentRef.current > 2000) {
        lastTypingSentRef.current = now
        channelRef.current?.send({ type: 'broadcast', event: 'typing', payload: { id: myId } })
      }
    }
  }
  const selectMention = (opt: MemberOption) => {
    setBody((cur) => cur.replace(/@(\w*)$/, `@${opt.name} `))
    setPendingMentions((cur) => cur.some((m) => m.id === opt.id) ? cur : [...cur, opt])
    setMentionQuery(null)
  }

  const pickImage = () => fileInputRef.current?.click()
  const onImageChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 8 * 1024 * 1024) { toast.error('Image must be under 8MB'); return }
    setSending(true)
    // Echo the picked photo immediately via a local blob URL -- the upload
    // itself (especially on a slow mobile connection) is the actual source
    // of the "takes so long to appear" delay, since previously nothing
    // showed until the upload AND the post-message RPC both finished.
    const tempId = `pending-${crypto.randomUUID()}`
    const localPreviewUrl = URL.createObjectURL(file)
    setMessages((cur) => [...cur, buildOptimisticMessage(tempId, 'image', '', null, null, replyingTo, localPreviewUrl)])
    try {
      const { blob, ext } = await compressImage(file)
      await send('image', { blob, ext, contentType: blob.type || 'image/jpeg', fileName: null, sizeBytes: blob.size }, null, tempId)
    } catch (e) {
      toast.error(friendlyError(e))
      setMessages((cur) => cur.filter((m) => m.id !== tempId))
    } finally {
      setSending(false)
    }
  }

  const pickDocument = () => documentInputRef.current?.click()
  const onDocumentChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 25 * 1024 * 1024) { toast.error('File must be under 25MB'); return }
    setSending(true)
    const tempId = `pending-${crypto.randomUUID()}`
    const ext = extFor(file)
    setMessages((cur) => [...cur, buildOptimisticMessage(tempId, 'file', '', null, null, replyingTo, undefined, file.name, file.size)])
    try {
      // Read the picked document fully into memory before uploading.
      // Photos already go through a canvas re-encode (compressImage),
      // which forces their bytes to materialize up front; voice messages
      // are in-memory MediaRecorder blobs. Documents were handed to the
      // upload as the raw picked File, which on Android can still be
      // backed by a content:// stream (picked from Drive, a file manager,
      // etc.) that isn't fully resident yet -- letting the upload request
      // read it lazily is what surfaced as a generic "failed to fetch"
      // with no real network problem. Reading it explicitly here forces
      // the read to happen up front and fail with a clear reason if the
      // document genuinely can't be read.
      const buffer = await file.arrayBuffer()
      const blob = new Blob([buffer], { type: file.type || 'application/octet-stream' })
      await send('file', { blob, ext, contentType: file.type || 'application/octet-stream', fileName: file.name, sizeBytes: file.size }, null, tempId)
    } catch (e) {
      toast.error(friendlyError(e))
      setMessages((cur) => cur.filter((m) => m.id !== tempId))
    } finally {
      setSending(false)
    }
  }

  const shareLocation = () => {
    if (!navigator.geolocation) { toast.error("This device can't share its location"); return }
    setSending(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const payload = JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        await send('location', null, null, undefined, payload)
      },
      (err) => {
        const message = err.code === err.PERMISSION_DENIED
          ? 'Location access is blocked for this app — enable it in your browser/app settings'
          : err.code === err.TIMEOUT
            ? "Couldn't get a location fix in time — try again somewhere with a clearer GPS/network signal"
            : 'Could not determine your location right now'
        toast.error(message)
        setSending(false)
      },
      // A first-fix GPS lock indoors or on a weak signal routinely takes
      // longer than 10s -- that was timing out before any fix came back.
      // maximumAge lets a position cached in the last minute answer
      // instantly instead of forcing a fresh fix every time.
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 },
    )
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      recordedChunksRef.current = []
      recorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunksRef.current.push(e.data) }
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        if (recordTimerRef.current) { clearInterval(recordTimerRef.current); recordTimerRef.current = null }
        setRecordSeconds(0)
        const durationSeconds = (Date.now() - recordStartRef.current) / 1000
        if (durationSeconds < 1) return
        const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' })
        setSending(true)
        const tempId = `pending-${crypto.randomUUID()}`
        const localPreviewUrl = URL.createObjectURL(blob)
        setMessages((cur) => [...cur, buildOptimisticMessage(tempId, 'voice', '', null, Math.round(durationSeconds), replyingTo, localPreviewUrl)])
        try {
          await send('voice', { blob, ext: 'webm', contentType: 'audio/webm', fileName: null, sizeBytes: blob.size }, Math.round(durationSeconds), tempId)
        } catch (e) {
          toast.error(friendlyError(e))
          setMessages((cur) => cur.filter((m) => m.id !== tempId))
        } finally {
          setSending(false)
        }
      }
      recorderRef.current = recorder
      recordStartRef.current = Date.now()
      recorder.start()
      setRecording(true)
      setRecordSeconds(0)
      recordTimerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000)
    } catch (e) {
      console.error('[ChatThread] getUserMedia failed', e)
      toast.error('Microphone access denied or unavailable')
    }
  }
  const stopRecording = () => {
    recorderRef.current?.stop()
    setRecording(false)
  }

  const react = async (messageId: string, emoji: string) => {
    setPickerFor(null)
    setSelecting(false)
    setSelectedIds(new Set())
    const { error } = await supabase.rpc('toggle_chat_reaction', { p_message_id: messageId, p_emoji: emoji })
    if (error) toast.error(friendlyError(error))
    else loadMessages()
  }

  const remove = async (messageId: string) => {
    const { error } = await supabase.rpc('delete_chat_message', { p_message_id: messageId })
    if (error) { toast.error(friendlyError(error)); return }
    setMessages((cur) => cur.map((m) => m.id === messageId ? { ...m, body: t('chat.messageDeleted'), is_deleted: true } : m))
  }

  // WhatsApp-style long-press selection: pressing a bubble for ~450ms
  // enters selection mode (top bar replaces the normal header) instead of
  // the old always-visible per-bubble reply/delete icons, which cluttered
  // every row. A short tap right after the timer fires must NOT also
  // toggle the selection off -- longPressFiredRef absorbs that one click.
  const exitSelecting = () => { setSelecting(false); setSelectedIds(new Set()); setPickerFor(null) }
  const toggleSelect = (id: string) => {
    setSelectedIds((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id); else next.add(id)
      if (next.size === 0) setSelecting(false)
      return next
    })
  }
  const startSelecting = (m: Message) => {
    longPressFiredRef.current = true
    setSelecting(true)
    setSelectedIds(new Set([m.id]))
    // WhatsApp shows the quick-react row only as part of this long-press
    // gesture, not as an always-visible button under every message.
    if (canPost) setPickerFor(m.id)
  }
  const onBubblePointerDown = (m: Message) => {
    if (m.is_deleted || m.pending || m.kind === 'call' || selecting) return
    longPressTimerRef.current = setTimeout(() => startSelecting(m), 450)
  }
  const onBubblePointerUp = () => {
    if (longPressTimerRef.current) { clearTimeout(longPressTimerRef.current); longPressTimerRef.current = null }
  }
  const onBubbleClickCapture = (m: Message, e: React.MouseEvent) => {
    // This fires on the CAPTURE phase, before any descendant's own
    // handlers -- including the floating quick-react popup rendered
    // inside this same per-message container. Without this bail-out, a
    // tap on an emoji in that popup got treated as a plain
    // toggle-selection tap on the bubble underneath it, and the emoji
    // button's own onClick never ran at all (capture-phase
    // stopPropagation below already halted it before it got that far).
    if ((e.target as HTMLElement).closest('[data-reaction-picker]')) return
    if (longPressFiredRef.current) { longPressFiredRef.current = false; e.preventDefault(); e.stopPropagation(); return }
    if (selecting) { e.preventDefault(); e.stopPropagation(); if (!m.is_deleted) toggleSelect(m.id) }
  }

  const selectedMessages = messages.filter((m) => selectedIds.has(m.id))
  const canDeleteAllSelected = selectedMessages.length > 0 && selectedMessages.every((m) => !m.is_deleted && (isMine(m, myId ?? '') || canModerate))
  const canCopyAllSelected = selectedMessages.length > 0 && selectedMessages.every((m) => m.kind === 'text' && !m.is_deleted)
  const canReplySelected = selectedMessages.length === 1 && !selectedMessages[0].is_deleted && canPost
  const canMuteSelected = selectedMessages.length === 1 && canModerate && myId != null && !isMine(selectedMessages[0], myId) && !selectedMessages[0].is_deleted
  const canEditSelected = selectedMessages.length === 1 && !selectedMessages[0].is_deleted && selectedMessages[0].kind === 'text'
    && myId != null && isMine(selectedMessages[0], myId) && (Date.now() - new Date(selectedMessages[0].created_at).getTime()) < 15 * 60 * 1000

  const deleteSelected = async () => {
    const ids = [...selectedIds]
    exitSelecting()
    await Promise.allSettled(ids.map((id) => remove(id)))
  }
  const copySelected = async () => {
    const text = messages.filter((m) => selectedIds.has(m.id)).map((m) => m.body).join('\n')
    exitSelecting()
    try { await navigator.clipboard.writeText(text); toast.success('Copied') } catch { toast.error('Could not copy') }
  }
  const replySelected = () => {
    const only = selectedMessages[0]
    exitSelecting()
    if (only) setReplyingTo(only)
  }
  const editSelected = () => {
    const only = selectedMessages[0]
    exitSelecting()
    if (only) { setReplyingTo(null); setEditingId(only.id); setBody(only.body) }
  }
  const muteSelected = async () => {
    const only = selectedMessages[0]
    exitSelecting()
    if (only) await muteSender(only)
  }

  const muteSender = async (m: Message) => {
    const reason = window.prompt('Reason for muting (optional):') ?? ''
    const { error } = await supabase.rpc('mute_chat_member', {
      p_group_id: groupId, p_portal_user_id: m.sender_portal_user_id, p_admin_user_id: m.sender_admin_user_id, p_reason: reason || null,
    })
    if (error) { toast.error(friendlyError(error)); return }
    toast.success(`${m.sender_name ?? 'Member'} muted in this chat`)
  }

  const loadMuted = async () => {
    const { data } = await supabase.from('chat_group_mutes').select('id, muted_portal_user_id, muted_admin_user_id, reason').eq('group_id', groupId)
    const rows = await Promise.all((data ?? []).map(async (r) => {
      const { data: name } = await supabase.rpc('resolve_chat_sender_name', { p_sender_portal_user_id: r.muted_portal_user_id, p_sender_admin_user_id: r.muted_admin_user_id })
      return { key: r.id, portal_user_id: r.muted_portal_user_id, admin_user_id: r.muted_admin_user_id, name, reason: r.reason } as MutedMember
    }))
    setMuted(rows)
  }
  const openMuted = () => { setShowMuted(true); loadMuted() }

  const openMedia = async () => {
    setMediaOpen(true)
    setMediaLoading(true)
    const { data } = await supabase
      .from('chat_messages')
      // The embedded chat_message_keys select needs no explicit filter
      // to "my own row" -- its own RLS policy already restricts it to
      // that, the same way it does for get_chat_messages.
      .select('id, kind, attachment_path, attachment_duration_seconds, attachment_file_name, attachment_file_size_bytes, encrypted, attachment_iv, attachment_file_name_iv, chat_message_keys(wrapped_key, wrap_iv, sender_public_key_jwk)')
      .eq('group_id', groupId)
      .in('kind', ['image', 'voice', 'file'])
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
    const rows = (data ?? []) as MediaItem[]
    const anyEncrypted = rows.some((r) => r.encrypted)
    if (anyEncrypted) {
      const { privateKey } = await getIdentityKeyPair(supabase)
      for (const r of rows) {
        if (r.encrypted && r.attachment_file_name && r.attachment_file_name_iv) {
          const key = r.chat_message_keys[0]
          r.attachment_file_name = key
            ? await decryptMessageBody(privateKey, { body: r.attachment_file_name, encrypted: true, body_iv: r.attachment_file_name_iv, my_wrapped_key: key.wrapped_key, my_wrap_iv: key.wrap_iv, sender_public_key_jwk: key.sender_public_key_jwk })
            : UNDECRYPTABLE_PLACEHOLDER
        }
      }
    }
    setMediaItems(rows)
    setMediaLoading(false)
  }

  useImperativeHandle(ref, () => ({
    openSearch: () => setSearchOpen(true),
    openMedia,
    openMuted,
    muteThread,
    unmuteThread,
    clearChat,
    exportChat,
  }))

  useEffect(() => { onMutedChange?.(threadMuted) }, [threadMuted]) // eslint-disable-line react-hooks/exhaustive-deps
  const unmute = async (m: MutedMember) => {
    const { error } = await supabase.rpc('unmute_chat_member', { p_group_id: groupId, p_portal_user_id: m.portal_user_id, p_admin_user_id: m.admin_user_id })
    if (error) { toast.error(friendlyError(error)); return }
    setMuted((cur) => cur.filter((x) => x.key !== m.key))
  }

  // Best-effort name for whoever's typing: looked up from their past
  // messages in this thread rather than a dedicated lookup call, since
  // the broadcast payload only carries their id. Falls back to a plain
  // "typing…" bubble (no name) if they haven't posted here yet.
  const typingNames = [...typingIds]
    .map((id) => [...messages].reverse().find((m) => m.sender_portal_user_id === id || m.sender_admin_user_id === id)?.sender_name)
    .filter((n): n is string => !!n)

  const searchMatches = searchQuery.trim()
    ? messages.filter((m) => !m.is_deleted && m.kind === 'text' && m.body.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : []
  const goToMatch = (index: number) => {
    if (searchMatches.length === 0) return
    const clamped = ((index % searchMatches.length) + searchMatches.length) % searchMatches.length
    setSearchMatchIndex(clamped)
    messageRefs.current.get(searchMatches[clamped].id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const closeSearch = () => { setSearchOpen(false); setSearchQuery(''); setSearchMatchIndex(0) }

  useEffect(() => {
    if (searchQuery.trim()) goToMatch(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery])

  if (loading) return <div className="text-center py-16 text-gs-text-muted font-sans text-[14px]">{t('common.loading')}</div>

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {selecting && (
        <div className="fixed inset-x-0 top-0 z-[60] bg-gs-surface-2 border-b border-gs-border pt-[env(safe-area-inset-top,0px)]">
          <div className="max-w-2xl mx-auto flex items-center gap-3 px-3 py-2.5">
            <button onClick={exitSelecting} className="text-gs-text hover:text-gs-primary cursor-pointer p-1.5"><BackIcon /></button>
            <span className="flex-1 font-sans font-bold text-gs-text">{selectedIds.size}</span>
            {canReplySelected && <button onClick={replySelected} title={t('chat.reply')} className="text-gs-text hover:text-gs-primary cursor-pointer p-1.5"><CornerUpLeft size={18} /></button>}
            {canEditSelected && <button onClick={editSelected} title={t('chat.edit')} className="text-gs-text hover:text-gs-primary cursor-pointer p-1.5"><Pencil size={18} /></button>}
            {canCopyAllSelected && <button onClick={copySelected} title={t('chat.copy')} className="text-gs-text hover:text-gs-primary cursor-pointer p-1.5"><Copy size={18} /></button>}
            <button onClick={() => setShowForwardModal(true)} title={t('chat.forward')} className="text-gs-text hover:text-gs-primary cursor-pointer p-1.5"><Forward size={18} /></button>
            {canMuteSelected && <button onClick={muteSelected} title={t('chat.muteThisPerson')} className="text-gs-text hover:text-amber-500 cursor-pointer p-1.5"><ShieldOff size={18} /></button>}
            {canDeleteAllSelected && <button onClick={deleteSelected} title={t('chat.delete')} className="text-gs-text hover:text-red-500 cursor-pointer p-1.5"><Trash2 size={18} /></button>}
          </div>
        </div>
      )}

      {showForwardModal && (
        <ForwardModal
          messages={selectedMessages.map((m): ForwardableMessage => ({
            id: m.id, body: m.body, kind: m.kind as 'text' | 'image' | 'voice' | 'file' | 'location',
            attachment_path: m.attachment_path, attachment_duration_seconds: m.attachment_duration_seconds,
            // body and attachment_file_name are already plaintext here --
            // decryptLoadedMessages replaces the ciphertext in-memory as
            // soon as a message loads. Only the attachment BYTES in
            // storage are still ciphertext, so ForwardModal needs this
            // key material to decrypt them before re-encrypting per
            // destination.
            attachment_file_name: m.attachment_file_name, attachment_file_size_bytes: m.attachment_file_size_bytes,
            encrypted: !!m.encrypted, attachment_iv: m.attachment_iv ?? null,
            my_wrapped_key: m.my_wrapped_key ?? null, my_wrap_iv: m.my_wrap_iv ?? null, sender_public_key_jwk: m.sender_public_key_jwk ?? null,
          }))}
          onClose={() => setShowForwardModal(false)}
          onDone={() => { setShowForwardModal(false); exitSelecting() }}
        />
      )}

      {searchOpen ? (
        <div className="flex items-center gap-2 mb-2">
          <SearchIcon size={15} className="text-gs-text-muted shrink-0" />
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') goToMatch(e.shiftKey ? searchMatchIndex - 1 : searchMatchIndex + 1) }}
            placeholder={t('chat.searchPlaceholder')}
            className="flex-1 bg-gs-surface-2 text-gs-text placeholder:text-gs-text-muted rounded-full px-3.5 py-1.5 text-[13.5px] outline-none"
          />
          {searchQuery.trim() && (
            <span className="shrink-0 text-[11.5px] font-sans text-gs-text-muted tabular-nums">
              {searchMatches.length ? `${searchMatchIndex + 1}/${searchMatches.length}` : '0/0'}
            </span>
          )}
          <button onClick={() => goToMatch(searchMatchIndex - 1)} disabled={!searchMatches.length} className="shrink-0 text-gs-text-muted hover:text-gs-text disabled:opacity-30 cursor-pointer"><ChevronUp size={18} /></button>
          <button onClick={() => goToMatch(searchMatchIndex + 1)} disabled={!searchMatches.length} className="shrink-0 text-gs-text-muted hover:text-gs-text disabled:opacity-30 cursor-pointer"><ChevronDown size={18} /></button>
          <button onClick={closeSearch} className="shrink-0 text-gs-text-muted hover:text-gs-text cursor-pointer"><X size={18} /></button>
        </div>
      ) : hideOverflowTrigger ? null : (
        <div className="flex justify-end items-center gap-2 mb-2 relative">
          {threadMuted && <BellOff size={14} className="text-gs-text-muted" />}
          <button onClick={() => setOverflowOpen((o) => !o)} className="text-gs-text-muted hover:text-gs-text cursor-pointer p-1 -m-1" aria-label="More options">
            <MoreVertical size={18} />
          </button>
          {overflowOpen && (
            <div className="absolute z-20 top-7 end-0 bg-gs-surface border border-gs-border rounded-xl shadow-lg py-1 w-52 select-none">
              <button onClick={() => { setSearchOpen(true); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                <SearchIcon size={15} className="text-gs-text-muted" /> {t('chat.search')}
              </button>
              <button onClick={() => { openMedia(); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                <Images size={15} className="text-gs-text-muted" /> {t('chat.mediaMenuItem')}
              </button>
              {canModerate && (
                <button onClick={() => { openMuted(); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                  <Users size={15} className="text-gs-text-muted" /> {t('chat.mutedMembersMenuItem')}
                </button>
              )}
              <button onClick={() => { exportChat(); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                <Download size={15} className="text-gs-text-muted" /> {t('chat.exportChat')}
              </button>
              <button onClick={() => { clearChat(); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-red-500 hover:bg-gs-surface-2 cursor-pointer">
                <Trash2 size={15} /> {t('chat.clearChat')}
              </button>
              <div className="h-px bg-gs-border my-1" />
              {threadMuted ? (
                <button onClick={() => { unmuteThread(); setOverflowOpen(false) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                  <Bell size={15} className="text-gs-text-muted" /> {t('chat.unmuteNotifications')}
                </button>
              ) : (
                <>
                  <p className="px-3 pt-1.5 pb-0.5 text-[11px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide">{t('chat.muteNotifications')}</p>
                  <button onClick={() => { muteThread('8h'); setOverflowOpen(false) }} className="w-full text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">{t('chat.duration8h')}</button>
                  <button onClick={() => { muteThread('1week'); setOverflowOpen(false) }} className="w-full text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">{t('chat.duration1week')}</button>
                  <button onClick={() => { muteThread('always'); setOverflowOpen(false) }} className="w-full text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">{t('chat.durationAlways')}</button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      <div
        className="flex-1 overflow-y-auto -mx-4 px-4 py-3 flex flex-col gap-3 mb-3"
        style={{
          backgroundColor: '#0b141a',
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'%3E%3Cg fill='%23ffffff' fill-opacity='0.025'%3E%3Ccircle cx='20' cy='20' r='2'/%3E%3Ccircle cx='60' cy='60' r='2'/%3E%3Ccircle cx='60' cy='20' r='1.2'/%3E%3Ccircle cx='20' cy='60' r='1.2'/%3E%3C/g%3E%3C/svg%3E\")",
        }}
      >
        {messages.length === 0 ? (
          <p className="text-center text-gs-text-muted font-sans text-[13.5px] py-8">{emptyText}</p>
        ) : messages.map((m) => {
          const mine = myId != null && isMine(m, myId)
          const isSelected = selectedIds.has(m.id)
          const isCurrentSearchMatch = searchMatches.length > 0 && searchMatches[searchMatchIndex]?.id === m.id
          return (
            <div
              key={m.id}
              ref={(el) => { if (el) messageRefs.current.set(m.id, el); else messageRefs.current.delete(m.id) }}
              className={`relative group flex flex-col select-none ${mine ? 'items-end' : 'items-start'} -mx-4 px-4 py-0.5 rounded-lg ${isSelected ? 'bg-gs-primary/15' : isCurrentSearchMatch ? 'bg-yellow-300/10 ring-1 ring-yellow-400/60' : ''}`}
              style={{ WebkitTouchCallout: 'none' }}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={() => onBubblePointerDown(m)}
              onPointerUp={onBubblePointerUp}
              onPointerLeave={onBubblePointerUp}
              onClickCapture={(e) => onBubbleClickCapture(m, e)}
            >
              {showSenderHeader && (
                <div className={`flex items-center gap-1.5 mb-0.5 ${mine ? 'flex-row-reverse' : 'flex-row'}`}>
                  <Avatar url={m.sender_avatar_url} name={m.sender_name} size={18} />
                  <span className="text-[11.5px] text-gs-text-muted font-sans">{m.sender_name ?? '—'}</span>
                </div>
              )}

              {m.reply_to_message_id && !m.is_deleted && (
                <div className={`flex items-center gap-2 text-[11.5px] font-sans px-2.5 py-1 mb-0.5 rounded-lg border-l-2 max-w-[75%] ${mine ? 'border-white/60 bg-white/10 text-white/80' : 'border-gs-border bg-gs-surface-2 text-gs-text-muted'}`}>
                  {m.reply_to_kind === 'image' && m.reply_to_attachment_path && (
                    <ReplyThumb path={m.reply_to_attachment_path} decrypt={{
                      encrypted: !!m.reply_to_encrypted, iv: m.reply_to_attachment_iv,
                      myWrappedKey: m.reply_to_my_wrapped_key, myWrapIv: m.reply_to_my_wrap_iv, senderPublicKeyJwk: m.reply_to_sender_public_key_jwk,
                    }} />
                  )}
                  <span className="truncate">
                    <span className="font-semibold">{m.reply_to_sender_name ?? '—'}: </span>
                    {m.reply_to_kind === 'image' ? t('chat.photo') : m.reply_to_kind === 'voice' ? t('chat.voiceMessage')
                      : m.reply_to_kind === 'file' ? t('chat.document') : m.reply_to_kind === 'location' ? t('chat.location')
                      : m.reply_to_body}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-1.5 max-w-[90%]">
                {selecting && (
                  <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${isSelected ? 'bg-gs-primary border-gs-primary' : 'border-gs-text-muted'}`}>
                    {isSelected && <Check size={13} className="text-white" />}
                  </span>
                )}
                <div className="flex flex-col">
                  {m.forwarded && !m.is_deleted && (
                    <span className="flex items-center gap-1 text-[11px] font-sans italic text-gs-text-muted mb-0.5">
                      <Forward size={11} /> {t('chat.forwarded')}
                    </span>
                  )}
                  {m.is_broadcast && !m.is_deleted && (
                    <span className="flex items-center gap-1 text-[11px] font-sans italic text-gs-text-muted mb-0.5">
                      <Megaphone size={11} /> {t('chat.broadcast')}
                    </span>
                  )}
                  {m.kind === 'call' && !m.is_deleted && parseCallLog(m.body) ? (() => {
                    const call = parseCallLog(m.body)!
                    const missed = call.outcome === 'missed' || call.outcome === 'declined'
                    return (
                      <div className={`flex items-center gap-2 rounded-2xl font-sans px-4 py-3 shadow-sm ${mine ? 'bg-gs-bubble-sent text-white rounded-tr-md' : 'bg-gs-surface-2 text-gs-text rounded-tl-md'}`}>
                        {call.call_kind === 'video' ? <Video size={17} className={missed ? 'text-red-400' : ''} /> : <Phone size={17} className={missed ? 'text-red-400' : ''} />}
                        <div className="flex flex-col">
                          <span className="text-[15px] font-medium">{call.call_kind === 'video' ? t('chat.videoCall') : t('chat.voiceCall')}</span>
                          <span className={`text-[11.5px] ${mine ? 'text-white/70' : 'text-gs-text-muted'}`}>{formatCallOutcome(call.outcome, call.duration_seconds, t)}</span>
                        </div>
                        <span className={`self-end text-[10px] select-none ${mine ? 'text-white/60' : 'text-gs-text-muted'}`} dir="ltr">{timeLabel(m.created_at)}</span>
                      </div>
                    )
                  })() : m.kind === 'location' && !m.is_deleted && parseLocation(m.body) ? (() => {
                    const loc = parseLocation(m.body)!
                    return (
                      <a
                        href={mapsSearchUrl(loc.lat, loc.lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className={`flex items-center gap-2 rounded-2xl font-sans px-4 py-3 shadow-sm ${mine ? 'bg-gs-bubble-sent text-white rounded-tr-md' : 'bg-gs-surface-2 text-gs-text rounded-tl-md'}`}
                      >
                        <MapPin size={17} />
                        <span className="text-[15px] font-medium">{t('chat.location')}</span>
                        <span className={`text-[10px] select-none ml-2 ${mine ? 'text-white/60' : 'text-gs-text-muted'}`} dir="ltr">{timeLabel(m.created_at)}</span>
                      </a>
                    )
                  })() : m.kind === 'poll' && !m.is_deleted ? (
                    <div className={`rounded-2xl font-sans px-3.5 py-2.5 shadow-sm ${mine ? 'bg-gs-bubble-sent text-white rounded-tr-md' : 'bg-gs-surface-2 text-gs-text rounded-tl-md'}`}>
                      <PollBubble messageId={m.id} question={m.body} isMine={mine} />
                    </div>
                  ) : m.kind === 'card' && !m.is_deleted ? (
                    <div className={`rounded-2xl font-sans px-3.5 py-2.5 shadow-sm ${mine ? 'bg-gs-bubble-sent text-white rounded-tr-md' : 'bg-gs-surface-2 text-gs-text rounded-tl-md'}`}>
                      <MessageCard messageId={m.id} fallback={m.body} />
                    </div>
                  ) : (
                    <div className={
                      !m.is_deleted && m.kind === 'text' && isEmojiOnlyShort(m.body)
                        ? 'font-sans text-[42px] leading-tight whitespace-pre-wrap break-words'
                        : `rounded-2xl font-sans text-[15.5px] font-medium whitespace-pre-wrap break-words shadow-sm ${m.kind === 'text' || m.kind === 'file' ? 'px-3.5 py-2.5' : 'p-1.5'} ${
                            m.is_deleted ? 'bg-transparent border border-dashed border-gs-border text-gs-text-muted italic px-3.5 py-2 shadow-none' : mine ? 'bg-gs-bubble-sent text-white rounded-tr-md' : 'bg-gs-surface-2 text-gs-text rounded-tl-md'
                          }`
                    }>
                      {m.is_deleted ? m.body : m.kind === 'text' ? (
                        <>
                          {renderBody(m.body, m.mentions, mine, searchQuery)}
                          <span className={`float-right ml-2 mt-1 text-[10px] select-none ${mine ? 'text-white/60' : 'text-gs-text-muted'}`} dir="ltr">{timeLabel(m.created_at)}</span>
                        </>
                      ) : m.kind === 'file' ? (
                        <FileBubble path={m.attachment_path ?? ''} fileName={m.attachment_file_name} fileSizeBytes={m.attachment_file_size_bytes} mine={mine} time={timeLabel(m.created_at)} decrypt={{
                          encrypted: !!m.encrypted, iv: m.attachment_iv, myWrappedKey: m.my_wrapped_key, myWrapIv: m.my_wrap_iv, senderPublicKeyJwk: m.sender_public_key_jwk,
                        }} />
                      ) : (
                        <div className="flex flex-col gap-1">
                          <AttachmentView path={m.attachment_path ?? ''} kind={m.kind as 'image' | 'voice'} duration={m.attachment_duration_seconds} localPreviewUrl={m.localPreviewUrl} decrypt={{
                            encrypted: !!m.encrypted, iv: m.attachment_iv, myWrappedKey: m.my_wrapped_key, myWrapIv: m.my_wrap_iv, senderPublicKeyJwk: m.sender_public_key_jwk,
                          }} />
                          <span className="px-2 pb-1 flex items-end justify-between gap-2">
                            {m.body && <span className="flex-1">{renderBody(m.body, m.mentions, mine, searchQuery)}</span>}
                            <span className={`shrink-0 text-[10px] select-none ${mine ? 'text-white/60' : 'text-gs-text-muted'}`} dir="ltr">{timeLabel(m.created_at)}</span>
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {!m.is_deleted && (
                <div className="flex items-center gap-1 mt-1 flex-wrap">
                  {!m.pending && (m.reactions ?? []).map((r) => (
                    <button key={r.emoji} onClick={() => react(m.id, r.emoji)}
                      className={`text-[12px] font-sans px-1.5 py-0.5 rounded-full border cursor-pointer ${r.reacted_by_me ? 'bg-gs-primary/20 border-gs-primary/50 text-gs-text' : 'bg-gs-surface-2 border-gs-border text-gs-text hover:bg-gs-surface'}`}>
                      {r.emoji} {r.count}
                    </button>
                  ))}
                  {m.edited && <span className="text-[11px] font-sans italic text-gs-text-muted">{t('chat.edited')}</span>}
                  {mine && (
                    <span className="text-gs-text-muted ms-0.5" title={m.pending ? t('chat.sending') : m.seen ? t('chat.seen') : t('chat.sent')}>
                      {m.pending ? <Clock size={12} /> : m.seen ? <CheckCheck size={13} className="text-sky-500" /> : <Check size={13} />}
                    </span>
                  )}
                </div>
              )}
              {pickerFor === m.id && (
                <div
                  data-reaction-picker
                  className={`absolute z-30 -top-11 ${mine ? 'right-4' : 'left-4'} bg-gs-surface border border-gs-border rounded-full shadow-lg px-2 py-1.5 flex gap-1.5`}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  {QUICK_EMOJIS.map((e) => (
                    <button key={e} onClick={() => react(m.id, e)} className="text-[19px] leading-none hover:scale-125 transition-transform cursor-pointer">{e}</button>
                  ))}
                  <button onClick={() => setFullEmojiOpen(true)} className="text-gs-text-muted hover:text-gs-text ps-1 cursor-pointer" title="More emoji"><PlusCircle size={19} /></button>
                </div>
              )}
            </div>
          )
        })}
        {typingIds.size > 0 && (
          <div className="flex items-center gap-1.5 bg-gs-surface-2 rounded-2xl px-3.5 py-2.5 w-fit">
            {/* Name and "typing" are separate flex children, each its own
                bidi run, instead of one string mixing an Urdu name (RTL)
                with the English word (LTR) -- same reordering bug already
                fixed for the sender name/time line above. */}
            <span className="flex items-center gap-1 text-[12.5px] font-sans text-gs-text-muted">
              {typingNames.length > 0 && <span>{typingNames.slice(0, 2).join(', ')}</span>}
              <span>{t('chat.typing')}</span>
            </span>
            <span className="flex gap-0.5">
              {[0, 1, 2].map((i) => (
                <span key={i} className="w-1.5 h-1.5 rounded-full bg-gs-text-muted animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {!canPost && (
        <p className="text-center text-gs-text-muted font-sans text-[12.5px] py-2">{noPostMessage ?? t('chat.onlyAdminsCanPost')}</p>
      )}

      {canPost && (
        <>
          {editingId && (
            <div className="flex items-center justify-between gap-2 bg-gs-surface-2 border border-gs-border rounded-xl px-3 py-2 mb-2">
              <div className="min-w-0 flex items-center gap-1.5">
                <Pencil size={13} className="text-gs-primary shrink-0" />
                <p className="text-[12.5px] font-sans font-semibold text-gs-text">{t('chat.editingMessage')}</p>
              </div>
              <button onClick={() => { setEditingId(null); setBody('') }} className="shrink-0 text-gs-text-muted hover:text-gs-text cursor-pointer"><X size={16} /></button>
            </div>
          )}
          {replyingTo && (
            <div className="flex items-center justify-between gap-2 bg-gs-surface-2 border border-gs-border rounded-xl px-3 py-2 mb-2">
              <div className="flex items-center gap-2 min-w-0">
                {!replyingTo.is_deleted && replyingTo.kind === 'image' && replyingTo.attachment_path && (
                  <ReplyThumb path={replyingTo.attachment_path} decrypt={{
                    encrypted: !!replyingTo.encrypted, iv: replyingTo.attachment_iv,
                    myWrappedKey: replyingTo.my_wrapped_key, myWrapIv: replyingTo.my_wrap_iv, senderPublicKeyJwk: replyingTo.sender_public_key_jwk,
                  }} />
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-sans font-semibold text-gs-text-muted">{t('chat.replyingTo', { name: replyingTo.sender_name ?? '—' })}</p>
                  <p className="text-[12.5px] font-sans text-gs-text truncate">
                    {replyingTo.is_deleted ? t('chat.messageDeleted')
                      : replyingTo.kind === 'image' ? t('chat.photo')
                      : replyingTo.kind === 'voice' ? t('chat.voiceMessage')
                      : replyingTo.kind === 'file' ? (replyingTo.attachment_file_name ?? t('chat.document'))
                      : replyingTo.kind === 'location' ? t('chat.location')
                      : replyingTo.body}
                  </p>
                </div>
              </div>
              <button onClick={() => setReplyingTo(null)} className="shrink-0 text-gs-text-muted hover:text-gs-text cursor-pointer"><X size={16} /></button>
            </div>
          )}
          <div className="flex gap-2 items-center relative">
            {mentionQuery !== null && mentionResults.length > 0 && (
              <div className="absolute bottom-[calc(100%+6px)] start-0 bg-gs-surface border border-gs-border rounded-xl shadow-lg py-1 w-56 max-h-48 overflow-y-auto z-20">
                {mentionResults.map((opt) => (
                  <button key={opt.id} onClick={() => selectMention(opt)} className="w-full flex items-center gap-2 text-start px-3 py-1.5 font-sans text-[13px] text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                    <Avatar url={opt.avatar_url} name={opt.name} size={20} />
                    {opt.name}
                  </button>
                ))}
              </div>
            )}
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onImageChosen} />
            <input ref={documentInputRef} type="file" className="hidden" onChange={onDocumentChosen} />
            {!recording && (
              <div className="relative">
                <button onClick={() => setAttachMenuOpen((o) => !o)} disabled={sending} className="text-gs-text-muted hover:text-gs-text p-2 cursor-pointer disabled:opacity-40" title={t('chat.attachTitle')}><Paperclip size={18} /></button>
                {attachMenuOpen && (
                  <div className="absolute z-20 bottom-11 start-0 bg-gs-surface border border-gs-border rounded-xl shadow-lg py-1 w-48 select-none">
                    <button onClick={() => { setAttachMenuOpen(false); pickImage() }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                      <ImageIcon size={15} className="text-gs-text-muted" /> {t('chat.photo')}
                    </button>
                    <button onClick={() => { setAttachMenuOpen(false); pickDocument() }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                      <FileText size={15} className="text-gs-text-muted" /> {t('chat.document')}
                    </button>
                    <button onClick={() => { setAttachMenuOpen(false); shareLocation() }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                      <MapPin size={15} className="text-gs-text-muted" /> {t('chat.location')}
                    </button>
                    <button onClick={() => { setAttachMenuOpen(false); setShowCreatePoll(true) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                      <BarChart2 size={15} className="text-gs-text-muted" /> {t('poll.menuItem')}
                    </button>
                    <button onClick={() => { setAttachMenuOpen(false); setShowAttachOrder(true) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                      <ShoppingCart size={15} className="text-gs-text-muted" /> {t('card.menuItem')}
                    </button>
                    {groupKind === 'committee' && (
                      <button onClick={() => { setAttachMenuOpen(false); setShowCreateCommitteeVote(true) }} className="w-full flex items-center gap-2.5 text-start px-3 py-2 text-[13px] font-sans text-gs-text hover:bg-gs-surface-2 cursor-pointer">
                        <Vote size={15} className="text-gs-text-muted" /> {t('poll.committeeVoteMenuItem')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            {recording ? (
              <div className="flex-1 flex items-center gap-2 bg-gs-surface-2 rounded-full px-4 py-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                <span className="text-[14px] font-sans text-gs-text tabular-nums">{String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:{String(recordSeconds % 60).padStart(2, '0')}</span>
                <span className="text-[13px] font-sans text-gs-text-muted">{t('chat.recording')}</span>
              </div>
            ) : (
              <input
                value={body}
                onChange={(e) => onBodyChange(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); editingId ? submitEdit() : send() } }}
                placeholder={placeholder}
                maxLength={2000}
                className="flex-1 bg-gs-surface-2 text-gs-text placeholder:text-gs-text-muted rounded-full px-4 py-2.5 text-[15px] outline-none border-2 border-transparent focus:border-gs-primary"
              />
            )}
            {recording ? (
              <button onClick={stopRecording} className="bg-red-600 text-white rounded-full w-11 h-11 shrink-0 flex items-center justify-center cursor-pointer" title={t('chat.stopRecordingTitle')}><Square size={16} /></button>
            ) : body.trim() ? (
              <button onClick={() => editingId ? submitEdit() : send()} disabled={sending} className={`${accentBg} text-white rounded-full w-11 h-11 shrink-0 flex items-center justify-center disabled:opacity-50 cursor-pointer`}>
                <Send size={16} />
              </button>
            ) : (
              <button onClick={startRecording} disabled={sending} className={`${accentBg} text-white rounded-full w-11 h-11 shrink-0 flex items-center justify-center disabled:opacity-40 cursor-pointer`} title={t('chat.recordVoiceTitle')}><Mic size={18} /></button>
            )}
          </div>
        </>
      )}

      {showCreatePoll && (
        <CreatePollModal groupId={groupId} onClose={() => setShowCreatePoll(false)} onCreated={() => {}} />
      )}

      {showCreateCommitteeVote && (
        <CreatePollModal groupId={groupId} committeeVote onClose={() => setShowCreateCommitteeVote(false)} onCreated={() => {}} />
      )}

      {showAttachOrder && (
        <AttachOrderModal groupId={groupId} onClose={() => setShowAttachOrder(false)} onSent={() => {}} />
      )}

      {showMuted && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4" onClick={() => setShowMuted(false)}>
          <div className="bg-gs-surface rounded-lg p-5 w-full max-w-sm shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3"><h3 className="font-sans text-[14px] font-bold text-gs-text">{t('chat.mutedMembersTitle')}</h3><button onClick={() => setShowMuted(false)} className="cursor-pointer text-gs-text-muted hover:text-gs-text"><X size={18} /></button></div>
            {muted.length === 0 ? (
              <p className="font-sans text-[13px] text-gs-text-muted">{t('chat.noOneMuted')}</p>
            ) : (
              <div className="space-y-2">
                {muted.map((m) => (
                  <div key={m.key} className="flex items-center justify-between gap-2 border border-gs-border rounded-lg px-3 py-2">
                    <div>
                      <p className="font-sans text-[13px] font-semibold text-gs-text">{m.name ?? '—'}</p>
                      {m.reason && <p className="font-sans text-[11.5px] text-gs-text-muted">{m.reason}</p>}
                    </div>
                    <button onClick={() => unmute(m)} className="text-[12px] font-sans font-semibold text-gs-primary hover:underline cursor-pointer">{t('chat.unmute')}</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {mediaOpen && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4" onClick={() => setMediaOpen(false)}>
          <div className="bg-gs-surface rounded-lg p-5 w-full max-w-md max-h-[80vh] overflow-y-auto shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-sans text-[14px] font-bold text-gs-text">{t('chat.mediaMenuItem')}</h3>
              <button onClick={() => setMediaOpen(false)} className="cursor-pointer text-gs-text-muted hover:text-gs-text"><X size={18} /></button>
            </div>
            {mediaLoading ? (
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: 6 }).map((_, i) => <div key={i} className="w-full aspect-square bg-gs-surface-2 rounded-lg animate-pulse" />)}
              </div>
            ) : mediaItems.length === 0 ? (
              <p className="font-sans text-[13px] text-gs-text-muted">{t('chat.nothingShared')}</p>
            ) : (
              <div className="flex flex-col gap-4">
                {mediaItems.some((m) => m.kind === 'image') && (
                  <div className="grid grid-cols-3 gap-2">
                    {mediaItems.filter((m) => m.kind === 'image').map((m) => (
                      <MediaThumb key={m.id} path={m.attachment_path} kind="image" duration={null} decrypt={mediaItemDecrypt(m)} />
                    ))}
                  </div>
                )}
                {mediaItems.some((m) => m.kind === 'voice') && (
                  <div className="flex flex-col gap-2">
                    {mediaItems.filter((m) => m.kind === 'voice').map((m) => (
                      <MediaThumb key={m.id} path={m.attachment_path} kind="voice" duration={m.attachment_duration_seconds} decrypt={mediaItemDecrypt(m)} />
                    ))}
                  </div>
                )}
                {mediaItems.some((m) => m.kind === 'file') && (
                  <div className="flex flex-col gap-1">
                    <p className="text-[11px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide">{t('chat.docsLabel')}</p>
                    {mediaItems.filter((m) => m.kind === 'file').map((m) => (
                      <div key={m.id} className="bg-gs-surface-2 rounded-lg px-3 py-2">
                        <FileBubble path={m.attachment_path} fileName={m.attachment_file_name} fileSizeBytes={m.attachment_file_size_bytes} mine={false} time="" decrypt={mediaItemDecrypt(m)} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {fullEmojiOpen && pickerFor && (
        <div className="fixed inset-0 bg-black/50 z-[110] flex items-end sm:items-center justify-center" onClick={() => setFullEmojiOpen(false)}>
          <div className="bg-gs-surface rounded-t-2xl sm:rounded-2xl p-4 w-full sm:max-w-md max-h-[60vh] overflow-y-auto shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-sans text-[14px] font-bold text-gs-text">{t('chat.reactTitle')}</h3>
              <button onClick={() => setFullEmojiOpen(false)} className="cursor-pointer text-gs-text-muted hover:text-gs-text"><X size={18} /></button>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {FULL_EMOJIS.map((e, i) => (
                <button key={`${e}-${i}`} onClick={() => { setFullEmojiOpen(false); react(pickerFor, e) }} className="text-[22px] leading-none p-1.5 rounded-lg hover:bg-gs-surface-2 cursor-pointer">{e}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
})

export default ChatThread
