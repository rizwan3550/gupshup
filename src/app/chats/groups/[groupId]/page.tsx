'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Settings } from 'lucide-react'
import { BackIcon } from '@/components/BackIcon'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import ChatThread from '@/components/ChatThread'
import { useLanguage } from '@/lib/i18n/LanguageContext'

export default function GroupThreadPage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { groupId } = useParams<{ groupId: string }>()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [name, setName] = useState<string | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [adminOnlyPosting, setAdminOnlyPosting] = useState(false)
  const [iAmAdmin, setIAmAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)

  const myId = portalUserId ?? committeeAdminId

  useEffect(() => {
    if (userLoading || !myId) { if (!userLoading) setLoading(false); return }
    (async () => {
      const [{ data, error }, { data: isAdmin }] = await Promise.all([
        supabase.from('chat_groups').select('name, avatar_url, admin_only_posting').eq('id', groupId).single(),
        supabase.rpc('chat_group_admin', { p_group_id: groupId }),
      ])
      if (error || !data) { setDenied(true); setLoading(false); return }
      setName(data.name)
      setAvatarUrl(data.avatar_url)
      setAdminOnlyPosting(data.admin_only_posting)
      setIAmAdmin(!!isAdmin)
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, myId, groupId])

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !myId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.needAccountGroups')}</div>
  if (denied) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.groupNotAvailable')}</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4 flex flex-col h-screen">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/" className="text-gs-text-muted hover:text-gs-text shrink-0"><BackIcon /></Link>
          <Avatar url={avatarUrl} name={name} size={34} />
          <h1 className="font-bold text-gs-text truncate">{name}</h1>
        </div>
        <Link href={`/chats/groups/${groupId}/info`} className="text-gs-text-muted hover:text-gs-text shrink-0"><Settings size={19} /></Link>
      </div>
      <ChatThread
        groupId={groupId}
        groupKind="custom"
        myId={myId}
        canModerate={false}
        canPost={!adminOnlyPosting || iAmAdmin}
        accentBg="bg-gs-primary"
        placeholder={t('chat.messageGroup')}
        emptyText={t('chat.emptySayHi')}
      />
    </div>
  )
}
