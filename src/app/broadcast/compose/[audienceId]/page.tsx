'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Megaphone } from 'lucide-react'
import { toast } from 'sonner'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { friendlyError } from '@/lib/errors'
import { prepareEncryptedSend } from '@/lib/e2ee'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Person { id: string; name: string; is_portal: boolean; avatar_url: string | null }

export default function ComposeBroadcastPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { audienceId } = useParams<{ audienceId: string }>()
  const { loading: userLoading, loggedIn, isGroupAdmin } = useMyIdentity()
  const [recipients, setRecipients] = useState<Person[] | null>(null)
  const [body, setBody] = useState('')
  const [sendProgress, setSendProgress] = useState<{ sent: number; total: number } | null>(null)

  useEffect(() => {
    if (!isGroupAdmin) return
    supabase.rpc('get_broadcast_audience_recipients', { p_audience_id: audienceId }).then(({ data, error }) => {
      if (error) { toast.error(friendlyError(error)); router.push('/broadcast/new'); return }
      setRecipients((data ?? []) as Person[])
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGroupAdmin, audienceId])

  const send = async () => {
    if (sendProgress || !body.trim() || !recipients || recipients.length === 0) return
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

  if (userLoading || recipients === null) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('common.needAccount')}</div>
  if (!isGroupAdmin) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('broadcast.groupAdminOnly')}</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4 shrink-0">
        <Link href="/broadcast/new" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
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
          <p className="font-sans text-[13px] text-gs-text-muted">{t('broadcast.recipientsCount', { count: recipients.length })}</p>

          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={6}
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
