'use client'
import { useRef, useState } from 'react'
import Link from 'next/link'
import { Camera } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { friendlyError } from '@/lib/errors'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import { BackIcon } from '@/components/BackIcon'

const MAX_SIZE = 5 * 1024 * 1024
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

export default function ProfilePage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { loading, loggedIn, myName, myAvatarUrl } = useMyIdentity()
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const displayUrl = avatarUrl ?? myAvatarUrl

  const pick = () => fileInputRef.current?.click()

  const onChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!ACCEPTED.includes(file.type)) { toast.error(t('profile.invalidType')); return }
    if (file.size > MAX_SIZE) { toast.error(t('profile.tooLarge')); return }

    setUploading(true)
    try {
      const fileName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`
      const { data, error: upErr } = await supabase.storage.from('images').upload(fileName, file)
      if (upErr) throw upErr
      const { data: urlData } = supabase.storage.from('images').getPublicUrl(data.path)
      const { error } = await supabase.rpc('set_my_avatar_url', { p_avatar_url: urlData.publicUrl })
      if (error) throw error
      setAvatarUrl(urlData.publicUrl)
      toast.success(t('profile.updated'))
    } catch (err) {
      toast.error(friendlyError(err))
    } finally {
      setUploading(false)
    }
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('common.needAccount')}</div>

  return (
    <div className="min-h-screen max-w-md mx-auto px-5 py-4">
      <div className="flex items-center gap-3 mb-8">
        <Link href="/" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="font-bold text-gs-text">{t('profile.title')}</h1>
      </div>

      <div className="flex flex-col items-center gap-4">
        <button onClick={pick} disabled={uploading} className="relative cursor-pointer disabled:opacity-60" title="Change photo">
          <Avatar url={displayUrl} name={myName} size={112} />
          <span className="absolute bottom-0 right-0 bg-gs-primary text-white rounded-full w-8 h-8 flex items-center justify-center border-2 border-gs-bg">
            <Camera size={15} />
          </span>
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onChosen} />
        <p className="font-semibold text-gs-text text-[16px]">{myName ?? t('profile.you')}</p>
        <p className="text-[13px] text-gs-text-muted font-sans text-center max-w-xs">
          {uploading ? t('profile.uploading') : t('profile.tapToChange')}
        </p>
      </div>
    </div>
  )
}
