'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Users } from 'lucide-react'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import ChatThread from '@/components/ChatThread'
import { useLanguage } from '@/lib/i18n/LanguageContext'

export default function CommitteeChatPage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { loading: userLoading, loggedIn, committeeAdminId } = useMyIdentity()
  const [groupId, setGroupId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!committeeAdminId) { if (!userLoading) setLoading(false); return }
    supabase.from('chat_groups').select('id').eq('kind', 'committee').single().then(({ data }) => {
      setGroupId(data?.id ?? null)
      setLoading(false)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committeeAdminId, userLoading])

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !committeeAdminId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.committeeNotLinked')}</div>
  if (!groupId) return null

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <Users size={18} className="text-gs-primary" />
        <h1 className="font-bold text-gs-text">{t('chat.committeeChatTitle')}</h1>
      </div>
      <ChatThread
        groupId={groupId}
        groupKind="committee"
        myId={committeeAdminId}
        canModerate={false}
        accentBg="bg-gs-primary"
        placeholder={t('chat.messageCommittee')}
        emptyText={t('chat.emptyStartConversation')}
      />
    </div>
  )
}
