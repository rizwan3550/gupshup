'use client'
import { useEffect, useState } from 'react'
import { X, Check } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'
import { Avatar } from '@/components/Avatar'
import { ChatRowData } from '@/components/ChatRow'

export interface ForwardableMessage {
  id: string
  body: string
  kind: 'text' | 'image' | 'voice' | 'file' | 'location'
  attachment_path: string | null
  attachment_duration_seconds: number | null
  attachment_file_name: string | null
  attachment_file_size_bytes: number | null
}

function extFor(path: string) {
  const ext = path.split('.').pop()
  return ext && ext.length <= 5 ? ext : 'bin'
}

export function ForwardModal({ messages, onClose, onDone }: { messages: ForwardableMessage[]; onClose: () => void; onDone: () => void }) {
  const supabase = createClient()
  const [chats, setChats] = useState<ChatRowData[]>([])
  const [loading, setLoading] = useState(true)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [sending, setSending] = useState(false)

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc('list_my_chats')
      setChats((data ?? []) as ChatRowData[])
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggle = (id: string) => setPicked((cur) => {
    const next = new Set(cur)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  const send = async () => {
    if (picked.size === 0) return
    setSending(true)
    try {
      for (const destId of picked) {
        for (const m of messages) {
          if (m.kind === 'text' || m.kind === 'location') {
            const { error } = await supabase.rpc('post_community_chat_message', {
              p_group_id: destId, p_body: m.body, p_kind: m.kind, p_forwarded: true,
            })
            if (error) throw error
          } else {
            const newPath = `${destId}/${crypto.randomUUID()}.${extFor(m.attachment_path!)}`
            const { error: copyErr } = await supabase.storage.from('chat_media').copy(m.attachment_path!, newPath)
            if (copyErr) throw copyErr
            const { error } = await supabase.rpc('post_community_chat_message', {
              p_group_id: destId, p_body: m.body || '', p_kind: m.kind, p_attachment_path: newPath,
              p_attachment_duration_seconds: m.attachment_duration_seconds, p_forwarded: true,
              p_attachment_file_name: m.attachment_file_name, p_attachment_file_size_bytes: m.attachment_file_size_bytes,
            })
            if (error) throw error
          }
        }
      }
      toast.success(`Forwarded to ${picked.size} chat${picked.size > 1 ? 's' : ''}`)
      onDone()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-[150] flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="bg-gs-surface rounded-t-2xl sm:rounded-2xl w-full sm:max-w-sm max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gs-border">
          <h3 className="font-sans font-bold text-gs-text">Forward to…</h3>
          <button onClick={onClose} className="text-gs-text-muted hover:text-gs-text cursor-pointer"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-2">
          {loading ? (
            <p className="text-center text-gs-text-muted font-sans text-[13px] py-8">Loading…</p>
          ) : chats.length === 0 ? (
            <p className="text-center text-gs-text-muted font-sans text-[13px] py-8">No chats yet</p>
          ) : chats.map((c) => (
            <button
              key={c.group_id}
              onClick={() => toggle(c.group_id)}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-gs-surface-2 cursor-pointer text-left"
            >
              <Avatar url={c.avatar_url} name={c.title} size={40} />
              <span className="flex-1 font-sans text-[14px] text-gs-text truncate">{c.title}</span>
              <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${picked.has(c.group_id) ? 'bg-gs-primary border-gs-primary' : 'border-gs-border'}`}>
                {picked.has(c.group_id) && <Check size={13} className="text-white" />}
              </span>
            </button>
          ))}
        </div>
        <div className="px-4 py-3 border-t border-gs-border">
          <button
            onClick={send}
            disabled={picked.size === 0 || sending}
            className="w-full bg-gs-primary text-white font-sans font-semibold rounded-full py-2.5 disabled:opacity-40 cursor-pointer"
          >
            {sending ? 'Sending…' : `Send${picked.size ? ` (${picked.size})` : ''}`}
          </button>
        </div>
      </div>
    </div>
  )
}
