'use client'
import { useRef, useState } from 'react'
import Link from 'next/link'
import { Archive, ArchiveRestore, Bell, BellOff, Pin, PinOff, Trash2, FolderPlus } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import type { TranslationKey } from '@/lib/i18n/translations'
import { AddToFolderModal } from '@/components/AddToFolderModal'

export interface ChatRowData {
  group_id: string
  kind: 'general' | 'committee' | 'dm' | 'custom'
  title: string
  avatar_url: string | null
  last_body: string | null
  last_kind: 'text' | 'image' | 'voice' | 'call' | 'file' | 'location' | null
  last_created_at: string | null
  unread: boolean
  muted: boolean
  pinned: boolean
  archived: boolean
}

function parseCallLogPreview(body: string | null): { call_kind: 'voice' | 'video'; outcome: string } | null {
  if (!body) return null
  try {
    const parsed = JSON.parse(body)
    if (parsed && (parsed.call_kind === 'voice' || parsed.call_kind === 'video')) return parsed
  } catch { /* not a call-log body */ }
  return null
}

export function previewFor(c: ChatRowData, t: (key: TranslationKey, vars?: Record<string, string | number>) => string) {
  if (!c.last_created_at) return t('chat.noMessagesYetPreview')
  if (c.last_kind === 'image') return t('chat.photoPreview')
  if (c.last_kind === 'voice') return t('chat.voiceMessagePreview')
  if (c.last_kind === 'file') return t('chat.documentPreview')
  if (c.last_kind === 'location') return t('chat.locationPreview')
  if (c.last_kind === 'call') {
    const call = parseCallLogPreview(c.last_body)
    const label = (call?.call_kind === 'video' ? t('chat.videoCall') : t('chat.voiceCall')).toLowerCase()
    if (call?.outcome === 'missed') return t('chat.missedCallPreview', { label })
    if (call?.outcome === 'declined') return t('chat.declinedCallPreview', { label })
    return t('chat.callPreview', { label })
  }
  return c.last_body
}

export function timeLabelFor(iso: string | null, t: (key: TranslationKey, vars?: Record<string, string | number>) => string) {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return t('chat.yesterday')
  const sameYear = d.getFullYear() === now.getFullYear()
  return d.toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: '2-digit' })
}

export function hrefForChat(c: ChatRowData) {
  if (c.kind === 'general') return '/chats/village'
  if (c.kind === 'committee') return '/chats/committee'
  if (c.kind === 'dm') return `/chats/dm/${c.group_id}`
  return `/chats/groups/${c.group_id}`
}

// Shared by the Chats tab and the Community tab -- same row shape real
// WhatsApp uses in both its Chats and Communities lists. The divider is
// inset (starts after the avatar, not under it) matching that list style.
// Long-press (like a message in the thread itself) opens a Pin/Archive
// menu instead of navigating -- same timer + click-capture pattern as
// ChatThread's message selection.
export function ChatRow({ chat, onChanged }: { chat: ChatRowData; onChanged?: () => void }) {
  const supabase = createClient()
  const { t } = useLanguage()
  const [menuOpen, setMenuOpen] = useState(false)
  const [showFolderPicker, setShowFolderPicker] = useState(false)
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const firedRef = useRef(false)

  const onPointerDown = () => { pressTimerRef.current = setTimeout(() => { firedRef.current = true; setMenuOpen(true) }, 450) }
  const onPointerUp = () => { if (pressTimerRef.current) { clearTimeout(pressTimerRef.current); pressTimerRef.current = null } }
  const onClickCapture = (e: React.MouseEvent) => { if (firedRef.current) { firedRef.current = false; e.preventDefault(); e.stopPropagation() } }

  const togglePin = async () => {
    setMenuOpen(false)
    const { error } = await supabase.rpc('set_chat_thread_pinned', { p_group_id: chat.group_id, p_pinned: !chat.pinned })
    if (error) { toast.error(friendlyError(error)); return }
    onChanged?.()
  }
  const toggleArchive = async () => {
    setMenuOpen(false)
    const { error } = await supabase.rpc('set_chat_thread_archived', { p_group_id: chat.group_id, p_archived: !chat.archived })
    if (error) { toast.error(friendlyError(error)); return }
    onChanged?.()
  }
  const toggleMute = async () => {
    setMenuOpen(false)
    const { error } = await supabase.rpc(chat.muted ? 'unmute_chat_thread' : 'mute_chat_thread', { p_group_id: chat.group_id })
    if (error) { toast.error(friendlyError(error)); return }
    onChanged?.()
  }
  const deleteChat = async () => {
    if (!window.confirm(t('chat.deleteChatConfirm'))) return
    setMenuOpen(false)
    const { error } = await supabase.rpc('clear_chat_thread', { p_group_id: chat.group_id })
    if (error) { toast.error(friendlyError(error)); return }
    onChanged?.()
  }

  return (
    <div className="relative">
      <Link
        href={hrefForChat(chat)}
        className="flex items-center gap-3 px-3 py-3 hover:bg-gs-surface-2 rounded-xl transition-colors select-none"
        style={{ WebkitTouchCallout: 'none' }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onClickCapture={onClickCapture}
      >
        <Avatar url={chat.avatar_url} name={chat.title} size={50} />
        <div className="flex-1 min-w-0 border-b border-gs-border pb-3 -mb-3 flex flex-col gap-0.5">
          <div className="flex items-center justify-between gap-2">
            <p className={`truncate flex items-center gap-1.5 ${chat.unread ? 'font-bold text-gs-text' : 'font-semibold text-gs-text'}`}>
              {chat.pinned && <Pin size={12} className="text-gs-text-muted shrink-0" />}
              {chat.title}
            </p>
            <span className="shrink-0 text-[11.5px] text-gs-text-muted">{timeLabelFor(chat.last_created_at, t)}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] text-gs-text-muted truncate">{previewFor(chat, t)}</p>
            <span className="shrink-0 flex items-center gap-1.5">
              {chat.muted && <BellOff size={13} className="text-gs-text-muted" />}
              {chat.unread && <span className="w-2.5 h-2.5 rounded-full bg-gs-primary" />}
            </span>
          </div>
        </div>
      </Link>
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-[79]" onClick={() => setMenuOpen(false)} />
          <div className="fixed inset-x-0 top-0 z-[80] bg-gs-surface-2 border-b border-gs-border pt-[env(safe-area-inset-top,0px)] select-none">
            <div className="max-w-2xl mx-auto flex items-center gap-3 px-3 py-2.5">
              <button onClick={() => setMenuOpen(false)} className="text-gs-text hover:text-gs-primary cursor-pointer p-1.5"><BackIcon /></button>
              <span className="flex-1 font-sans font-bold text-gs-text">1</span>
              <button onClick={togglePin} title={chat.pinned ? t('chat.unpin') : t('chat.pin')} className="text-gs-text hover:text-gs-primary cursor-pointer p-1.5">{chat.pinned ? <PinOff size={18} /> : <Pin size={18} />}</button>
              <button onClick={() => { setMenuOpen(false); setShowFolderPicker(true) }} title={t('folders.addToFolderTitle')} className="text-gs-text hover:text-gs-primary cursor-pointer p-1.5"><FolderPlus size={18} /></button>
              <button onClick={toggleMute} title={chat.muted ? t('chat.unmute') : t('chat.mute')} className="text-gs-text hover:text-amber-500 cursor-pointer p-1.5">{chat.muted ? <Bell size={18} /> : <BellOff size={18} />}</button>
              <button onClick={toggleArchive} title={chat.archived ? t('chat.unarchive') : t('chat.archive')} className="text-gs-text hover:text-gs-primary cursor-pointer p-1.5">{chat.archived ? <ArchiveRestore size={18} /> : <Archive size={18} />}</button>
              <button onClick={deleteChat} title={t('chat.delete')} className="text-gs-text hover:text-red-500 cursor-pointer p-1.5"><Trash2 size={18} /></button>
            </div>
          </div>
        </>
      )}
      {showFolderPicker && <AddToFolderModal groupId={chat.group_id} onClose={() => { setShowFolderPicker(false); onChanged?.() }} />}
    </div>
  )
}
