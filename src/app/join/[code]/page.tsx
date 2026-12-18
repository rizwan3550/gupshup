'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { friendlyError } from '@/lib/errors'
import { Avatar } from '@/components/Avatar'
import { LoadingDots } from '@/components/LoadingDots'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Preview {
  group_id: string
  name: string
  avatar_url: string | null
  description: string | null
  member_count: number
  already_member: boolean
}

export default function JoinGroupPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { code } = useParams<{ code: string }>()
  const { loading: userLoading, loggedIn } = useMyIdentity()
  const [preview, setPreview] = useState<Preview | null | undefined>(undefined)
  const [joining, setJoining] = useState(false)

  useEffect(() => {
    if (userLoading || !loggedIn) return
    supabase.rpc('preview_group_invite', { p_invite_code: code }).then(({ data }) => {
      const row = (data as Preview[] | null)?.[0]
      setPreview(row ?? null)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, loggedIn, code])

  const join = async () => {
    if (joining || !preview) return
    setJoining(true)
    try {
      const { data, error } = await supabase.rpc('join_group_via_invite', { p_invite_code: code })
      if (error) throw error
      router.push(`/chats/groups/${data as string}`)
    } catch (e) {
      toast.error(friendlyError(e))
      setJoining(false)
    }
  }

  if (userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>

  if (!loggedIn) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-gs-text font-sans">{t('join.needAccount')}</p>
        <Link href="/login" className="bg-gs-primary text-white rounded-xl px-5 py-2.5 font-semibold font-sans">{t('join.goToLogin')}</Link>
      </div>
    )
  }

  if (preview === undefined) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>

  if (preview === null) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-2 px-6 text-center">
        <p className="text-gs-text font-sans font-semibold">{t('join.notFound')}</p>
        <Link href="/" className="text-gs-primary font-sans text-[13.5px] font-semibold mt-2">{t('join.backHome')}</Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
      <Avatar url={preview.avatar_url} name={preview.name} size={88} />
      <div>
        <h1 className="font-bold text-gs-text text-lg">{preview.name}</h1>
        {preview.description && <p className="text-gs-text-muted font-sans text-[13.5px] mt-1 max-w-xs">{preview.description}</p>}
        <p className="text-gs-text-muted font-sans text-[13px] mt-1">{t('groupInfo.membersCount', { count: preview.member_count })}</p>
      </div>
      {preview.already_member ? (
        <Link href={`/chats/groups/${preview.group_id}`} className="bg-gs-primary text-white rounded-xl px-6 py-2.5 font-semibold font-sans">
          {t('join.openGroup')}
        </Link>
      ) : (
        <button onClick={join} disabled={joining} className="bg-gs-primary text-white rounded-xl px-6 py-2.5 font-semibold font-sans cursor-pointer disabled:opacity-60">
          {joining ? t('join.joining') : t('join.joinButton')}
        </button>
      )}
    </div>
  )
}
