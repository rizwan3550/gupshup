'use client'
import { useEffect, useState } from 'react'
import { X, Check } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'
import { Avatar } from '@/components/Avatar'
import { ChatRowData } from '@/components/ChatRow'
import { getIdentityKeyPair, decryptAttachmentBlob, prepareEncryptedSend } from '@/lib/e2ee'
import { useLanguage } from '@/lib/i18n/LanguageContext'

export interface ForwardableMessage {
  id: string
  body: string
  kind: 'text' | 'image' | 'voice' | 'file' | 'location'
  attachment_path: string | null
  attachment_duration_seconds: number | null
  attachment_file_name: string | null
  attachment_file_size_bytes: number | null
  encrypted: boolean
  attachment_iv: string | null
  my_wrapped_key: string | null
  my_wrap_iv: string | null
  sender_public_key_jwk: JsonWebKey | null
}

function extFor(path: string) {
  const ext = path.split('.').pop()
  return ext && ext.length <= 5 ? ext : 'bin'
}

export function ForwardModal({ messages, onClose, onDone }: { messages: ForwardableMessage[]; onClose: () => void; onDone: () => void }) {
  const supabase = createClient()
  const { t } = useLanguage()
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

  const guessContentType = (kind: ForwardableMessage['kind'], ext: string): string => {
    if (kind === 'image') return 'image/jpeg'
    if (kind === 'voice') return 'audio/webm'
    const map: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }
    return map[ext] ?? 'application/octet-stream'
  }

  const send = async () => {
    if (picked.size === 0) return
    setSending(true)
    try {
      for (const destId of picked) {
        const destKind = chats.find((c) => c.group_id === destId)?.kind ?? 'general'
        for (const m of messages) {
          if (m.kind === 'text' || m.kind === 'location') {
            const prepared = await prepareEncryptedSend(supabase, destId, destKind, m.body)
            if (prepared.encrypted) {
              const { error } = await supabase.rpc('post_encrypted_chat_message', {
                p_group_id: destId, p_body_ciphertext: prepared.bodyCiphertext, p_body_iv: prepared.bodyIv,
                p_recipient_keys: prepared.recipientKeys, p_kind: m.kind, p_forwarded: true,
              })
              if (error) throw error
            } else {
              const { error } = await supabase.rpc('post_community_chat_message', {
                p_group_id: destId, p_body: m.body, p_kind: m.kind, p_forwarded: true,
              })
              if (error) throw error
            }
          } else {
            // The attachment's bytes in storage are ciphertext if the
            // source message was encrypted -- decrypt them with the
            // ORIGINAL message's key material before re-encrypting (or
            // not) for this destination, since a forwarded copy always
            // needs its own fresh content key wrapped for the new
            // chat's own members.
            const { data: ciphertextOrPlain, error: dlErr } = await supabase.storage.from('chat_media').download(m.attachment_path!)
            if (dlErr || !ciphertextOrPlain) throw dlErr ?? new Error('Could not load attachment')
            let plainBlob: Blob
            if (m.encrypted) {
              if (!m.attachment_iv || !m.my_wrapped_key || !m.my_wrap_iv || !m.sender_public_key_jwk) throw new Error("Can't forward this message")
              const { privateKey } = await getIdentityKeyPair(supabase)
              const decrypted = await decryptAttachmentBlob(privateKey, ciphertextOrPlain, m.attachment_iv, {
                wrappedKey: m.my_wrapped_key, wrapIv: m.my_wrap_iv, senderPublicKeyJwk: m.sender_public_key_jwk,
              })
              if (!decrypted) throw new Error("Can't forward this message")
              plainBlob = decrypted
            } else {
              plainBlob = ciphertextOrPlain
            }

            const ext = extFor(m.attachment_path!)
            const prepared = await prepareEncryptedSend(supabase, destId, destKind, m.body || '', { blob: plainBlob, fileName: m.attachment_file_name })
            const bytesToUpload = prepared.attachmentBlob ?? plainBlob
            const newPath = `${destId}/${crypto.randomUUID()}.${ext}`
            const { error: upErr } = await supabase.storage.from('chat_media').upload(newPath, bytesToUpload, {
              contentType: prepared.encrypted ? 'application/octet-stream' : guessContentType(m.kind, ext),
            })
            if (upErr) throw upErr

            if (prepared.encrypted) {
              const { error } = await supabase.rpc('post_encrypted_chat_message', {
                p_group_id: destId, p_body_ciphertext: prepared.bodyCiphertext, p_body_iv: prepared.bodyIv,
                p_recipient_keys: prepared.recipientKeys, p_kind: m.kind, p_attachment_path: newPath,
                p_attachment_iv: prepared.attachmentIv ?? null, p_attachment_duration_seconds: m.attachment_duration_seconds,
                p_attachment_file_name_ciphertext: prepared.fileNameCiphertext ?? null, p_attachment_file_name_iv: prepared.fileNameIv ?? null,
                p_attachment_file_size_bytes: bytesToUpload.size, p_forwarded: true,
              })
              if (error) throw error
            } else {
              const { error } = await supabase.rpc('post_community_chat_message', {
                p_group_id: destId, p_body: m.body || '', p_kind: m.kind, p_attachment_path: newPath,
                p_attachment_duration_seconds: m.attachment_duration_seconds, p_forwarded: true,
                p_attachment_file_name: m.attachment_file_name, p_attachment_file_size_bytes: bytesToUpload.size,
              })
              if (error) throw error
            }
          }
        }
      }
      toast.success(t('modal.forwardedToast', { count: picked.size }))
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
          <h3 className="font-sans font-bold text-gs-text">{t('modal.forwardTitle')}</h3>
          <button onClick={onClose} className="text-gs-text-muted hover:text-gs-text cursor-pointer"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-2">
          {loading ? (
            <p className="text-center text-gs-text-muted font-sans text-[13px] py-8">{t('common.loading')}</p>
          ) : chats.length === 0 ? (
            <p className="text-center text-gs-text-muted font-sans text-[13px] py-8">{t('modal.noChatsYet')}</p>
          ) : chats.map((c) => (
            <button
              key={c.group_id}
              onClick={() => toggle(c.group_id)}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-gs-surface-2 cursor-pointer text-start"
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
            {sending ? t('modal.sending') : `${t('modal.send')}${picked.size ? ` (${picked.size})` : ''}`}
          </button>
        </div>
      </div>
    </div>
  )
}
