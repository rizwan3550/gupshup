'use client'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Megaphone, Search } from 'lucide-react'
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
type Audience = 'residents' | 'committee' | 'manual'

export default function NewBroadcastPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { loading: userLoading, loggedIn, committeeAdminId } = useMyIdentity()
  const [audience, setAudience] = useState<Audience>('residents')
  const [roster, setRoster] = useState<Person[] | null>(null)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [body, setBody] = useState('')
  const [sendProgress, setSendProgress] = useState<{ sent: number; total: number } | null>(null)

  useEffect(() => {
    if (!committeeAdminId) return
    supabase.rpc('list_broadcast_recipients', { p_audience: 'all' }).then(({ data }) => {
      setRoster((data ?? []) as Person[])
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committeeAdminId])

  const filteredManual = useMemo(() => {
    if (!roster) return []
    const q = query.trim().toLowerCase()
    return roster.filter((p) => !q || p.name.toLowerCase().includes(q))
  }, [roster, query])

  const recipients = useMemo(() => {
    if (!roster) return []
    if (audience === 'residents') return roster.filter((p) => p.is_portal)
    if (audience === 'committee') return roster.filter((p) => !p.is_portal)
    return roster.filter((p) => selected.has(`${p.is_portal}-${p.id}`))
  }, [roster, audience, selected])

  const toggleSelected = (p: Person) => {
    const key = `${p.is_portal}-${p.id}`
    setSelected((cur) => {
      const next = new Set(cur)
      if (next.has(key)) next.delete(key); else next.add(key)
      return next
    })
  }

  const send = async () => {
    if (sendProgress || !body.trim() || recipients.length === 0) return
    const text = body.trim()
    setSendProgress({ sent: 0, total: recipients.length })
    let failures = 0
    for (const person of recipients) {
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
    else toast.success(t('broadcast.sentToast', { count: recipients.length }))
    router.push('/')
  }

  if (userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !committeeAdminId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('broadcast.committeeOnly')}</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4 shrink-0">
        <Link href="/" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <Megaphone size={18} className="text-gs-primary" />
        <h1 className="font-bold text-gs-text">{t('broadcast.title')}</h1>
      </div>

      {!roster ? (
        <div className="flex-1 flex items-center justify-center"><LoadingDots /></div>
      ) : sendProgress ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <LoadingDots />
          <p className="text-gs-text-muted font-sans text-[13.5px]">{t('broadcast.sendingProgress', { sent: sendProgress.sent, total: sendProgress.total })}</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto flex flex-col gap-4">
          <div>
            <p className="text-[12px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide mb-2">{t('broadcast.audienceLabel')}</p>
            <div className="flex flex-col gap-2">
              {(['residents', 'committee', 'manual'] as Audience[]).map((a) => (
                <button
                  key={a}
                  onClick={() => setAudience(a)}
                  className="w-full flex items-center justify-between gap-3 bg-gs-surface border border-gs-border rounded-2xl p-3.5 cursor-pointer text-start"
                >
                  <span className="text-[14px] font-sans text-gs-text">{t(`broadcast.audience.${a}` as const)}</span>
                  <span className={`w-4 h-4 rounded-full border-2 shrink-0 ${audience === a ? 'bg-gs-primary border-gs-primary' : 'border-gs-border'}`} />
                </button>
              ))}
            </div>
          </div>

          {audience === 'manual' && (
            <div>
              <div className="flex items-center gap-2 bg-gs-surface-2 border border-gs-border rounded-xl px-3 py-2 mb-2">
                <Search size={15} className="text-gs-text-muted" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('modal.searchByName')}
                  className="flex-1 bg-transparent outline-none text-[14px] font-sans"
                />
              </div>
              <div className="flex flex-col gap-1 max-h-60 overflow-y-auto">
                {filteredManual.map((p) => {
                  const key = `${p.is_portal}-${p.id}`
                  const checked = selected.has(key)
                  return (
                    <button
                      key={key}
                      onClick={() => toggleSelected(p)}
                      className="w-full flex items-center justify-between gap-3 bg-gs-surface border border-gs-border rounded-2xl p-3 cursor-pointer text-start"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Avatar url={p.avatar_url} name={p.name} size={32} />
                        <span className="font-sans text-[14px] text-gs-text truncate">{p.name}</span>
                      </span>
                      <span className={`w-5 h-5 rounded-md border-2 shrink-0 flex items-center justify-center ${checked ? 'bg-gs-primary border-gs-primary text-white' : 'border-gs-border'}`}>
                        {checked && '✓'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <p className="text-[12.5px] font-sans text-gs-text-muted">{t('broadcast.recipientCount', { count: recipients.length })}</p>

          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            placeholder={t('broadcast.messagePlaceholder')}
            className="w-full bg-gs-surface-2 border border-gs-border rounded-xl px-3.5 py-3 text-[14px] font-sans outline-none focus:border-gs-primary resize-none"
          />

          <button
            onClick={send}
            disabled={!body.trim() || recipients.length === 0}
            className="w-full bg-gs-primary text-white rounded-xl py-3 font-sans font-semibold cursor-pointer disabled:opacity-50"
          >
            {t('broadcast.sendButton', { count: recipients.length })}
          </button>
        </div>
      )}
    </div>
  )
}
