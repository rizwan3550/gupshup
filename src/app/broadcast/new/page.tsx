'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Megaphone, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { friendlyError } from '@/lib/errors'
import { Avatar } from '@/components/Avatar'
import { prepareEncryptedSend } from '@/lib/e2ee'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Person { id: string; name: string; is_portal: boolean; avatar_url: string | null }

export default function NewBroadcastPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId, isGroupAdmin } = useMyIdentity()
  const myId = portalUserId ?? committeeAdminId
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Person[]>([])
  const [selected, setSelected] = useState<Person[]>([])
  const [body, setBody] = useState('')
  const [sendProgress, setSendProgress] = useState<{ sent: number; total: number } | null>(null)

  useEffect(() => {
    if (!myId) return
    const selectedKeys = new Set(selected.map((p) => `${p.is_portal}-${p.id}`))
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc('search_people_to_message', { p_query: query })
      setResults(((data ?? []) as Person[]).filter((p) => !selectedKeys.has(`${p.is_portal}-${p.id}`)))
    }, 150)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, myId, selected])

  const toggleSelected = (p: Person) => {
    setSelected((cur) => cur.some((s) => s.id === p.id && s.is_portal === p.is_portal) ? cur : [...cur, p])
    setResults((cur) => cur.filter((r) => !(r.id === p.id && r.is_portal === p.is_portal)))
  }

  const removeSelected = (p: Person) => {
    setSelected((cur) => cur.filter((s) => !(s.id === p.id && s.is_portal === p.is_portal)))
  }

  const send = async () => {
    if (sendProgress || !body.trim() || selected.length === 0) return
    const text = body.trim()
    setSendProgress({ sent: 0, total: selected.length })
    let failures = 0
    for (const person of selected) {
      try {
        const { data: groupId, error: dmErr } = await supabase.rpc('find_or_create_dm', {
          p_target_portal_user_id: person.is_portal ? person.id : null,
          p_target_admin_user_id: person.is_portal ? null : person.id,
        })
        if (dmErr) throw dmErr
        const prepared = await prepareEncryptedSend(supabase, groupId as string, 'dm', text)
        const { error: sendErr } = prepared.encrypted
          ? await supabase.rpc('post_encrypted_chat_message', {
              p_group_id: groupId, p_body_ciphertext: prepared.bodyCiphertext, p_body_iv: prepared.bodyIv,
              p_recipient_keys: prepared.recipientKeys, p_is_broadcast: true,
            })
          : await supabase.rpc('post_community_chat_message', { p_group_id: groupId, p_body: text, p_is_broadcast: true })
        if (sendErr) throw sendErr
      } catch {
        failures += 1
      }
      setSendProgress((cur) => cur ? { sent: cur.sent + 1, total: cur.total } : cur)
    }
    if (failures > 0) toast.error(t('broadcast.someFailed', { count: failures }))
    else toast.success(t('broadcast.sentToast', { count: selected.length }))
    router.push('/')
  }

  if (userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !myId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('common.needAccount')}</div>
  if (!isGroupAdmin) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('broadcast.groupAdminOnly')}</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4 shrink-0">
        <Link href="/" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <Megaphone size={18} className="text-gs-primary" />
        <h1 className="font-bold text-gs-text">{t('broadcast.title')}</h1>
      </div>

      {sendProgress ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <LoadingDots />
          <p className="text-gs-text-muted font-sans text-[13.5px]">{t('broadcast.sendingProgress', { sent: sendProgress.sent, total: sendProgress.total })}</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto flex flex-col gap-3">
          <p className="text-[12.5px] font-sans text-gs-text-muted">{t('broadcast.explainer')}</p>

          {selected.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selected.map((p) => (
                <span key={`${p.is_portal}-${p.id}`} className="flex items-center gap-1.5 bg-gs-surface-2 rounded-full ps-1 pe-2.5 py-1">
                  <Avatar url={p.avatar_url} name={p.name} size={22} />
                  <span className="text-[12.5px] font-sans text-gs-text">{p.name}</span>
                  <button onClick={() => removeSelected(p)} className="text-gs-text-muted hover:text-gs-text cursor-pointer"><X size={13} /></button>
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 bg-gs-surface-2 border border-gs-border rounded-xl px-3 py-2">
            <Search size={15} className="text-gs-text-muted" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('modal.searchByName')}
              className="flex-1 bg-transparent outline-none text-[14px] font-sans"
            />
          </div>

          <div className="flex flex-col gap-1 max-h-60 overflow-y-auto">
            {results.map((p) => (
              <button
                key={`${p.is_portal}-${p.id}`}
                onClick={() => toggleSelected(p)}
                className="w-full flex items-center gap-2.5 bg-gs-surface border border-gs-border rounded-2xl p-3 cursor-pointer text-start"
              >
                <Avatar url={p.avatar_url} name={p.name} size={32} />
                <span className="font-sans text-[14px] text-gs-text truncate">{p.name}</span>
              </button>
            ))}
          </div>

          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            placeholder={t('broadcast.messagePlaceholder')}
            className="w-full bg-gs-surface-2 border border-gs-border rounded-xl px-3.5 py-3 text-[14px] font-sans outline-none focus:border-gs-primary resize-none"
          />

          <button
            onClick={send}
            disabled={!body.trim() || selected.length === 0}
            className="w-full bg-gs-primary text-white rounded-xl py-3 font-sans font-semibold cursor-pointer disabled:opacity-50"
          >
            {t('broadcast.sendButton', { count: selected.length })}
          </button>
        </div>
      )}
    </div>
  )
}
