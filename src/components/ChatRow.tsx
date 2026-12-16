import Link from 'next/link'
import { BellOff } from 'lucide-react'
import { Avatar } from '@/components/Avatar'

export interface ChatRowData {
  group_id: string
  kind: 'general' | 'committee' | 'dm' | 'custom'
  title: string
  avatar_url: string | null
  last_body: string | null
  last_kind: 'text' | 'image' | 'voice' | null
  last_created_at: string | null
  unread: boolean
  muted: boolean
}

export function previewFor(c: ChatRowData) {
  if (!c.last_created_at) return 'No messages yet'
  if (c.last_kind === 'image') return '📷 Photo'
  if (c.last_kind === 'voice') return '🎤 Voice message'
  return c.last_body
}

export function timeLabelFor(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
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
export function ChatRow({ chat }: { chat: ChatRowData }) {
  return (
    <Link href={hrefForChat(chat)} className="flex items-center gap-3 px-3 py-3 hover:bg-gs-surface-2 rounded-xl transition-colors">
      <Avatar url={chat.avatar_url} name={chat.title} size={50} />
      <div className="flex-1 min-w-0 border-b border-gs-border pb-3 -mb-3 flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2">
          <p className={`truncate ${chat.unread ? 'font-bold text-gs-text' : 'font-semibold text-gs-text'}`}>{chat.title}</p>
          <span className="shrink-0 text-[11.5px] text-gs-text-muted">{timeLabelFor(chat.last_created_at)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-gs-text-muted truncate">{previewFor(chat)}</p>
          <span className="shrink-0 flex items-center gap-1.5">
            {chat.muted && <BellOff size={13} className="text-gs-text-muted" />}
            {chat.unread && <span className="w-2.5 h-2.5 rounded-full bg-gs-primary" />}
          </span>
        </div>
      </div>
    </Link>
  )
}
