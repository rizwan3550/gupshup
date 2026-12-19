'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronRight, LogOut, Share2, Info, Bell, Lock, HardDrive, Languages, Accessibility, HelpCircle, Store, ClipboardList } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { BottomNav } from '@/components/BottomNav'
import { useLanguage } from '@/lib/i18n/LanguageContext'

const APP_VERSION = '1.8'

export default function SettingsPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t, lang, setLang } = useLanguage()
  const { loading, loggedIn, myName, myAvatarUrl, committeeAdminId } = useMyIdentity()
  const [loggingOut, setLoggingOut] = useState(false)
  const [showLangPicker, setShowLangPicker] = useState(false)

  const invite = () => {
    const text = "Join me on GupShup — our village's own chat app: https://gupshup.dhabpari.com"
    window.location.href = `sms:?body=${encodeURIComponent(text)}`
  }

  const logOut = async () => {
    if (loggingOut || !confirm(t('settings.confirmLogOut'))) return
    setLoggingOut(true)
    await supabase.auth.signOut()
    router.push('/login')
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('common.needAccount')}</div>

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="px-5 pt-5 pb-3 shrink-0">
        <h1 className="text-xl font-bold text-gs-text">{t('settings.title')}</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-20">
        <Link href="/profile" className="flex items-center gap-3 px-5 py-4 hover:bg-gs-surface-2 transition-colors">
          <Avatar url={myAvatarUrl} name={myName} size={54} />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gs-text truncate">{myName ?? t('profile.you')}</p>
            <p className="text-[12.5px] text-gs-text-muted">{t('settings.editProfileHint')}</p>
          </div>
          <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
        </Link>

        <div className="border-t border-gs-border mt-2">
          <Link href="/settings/notifications" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-start">
            <Bell size={19} className="text-gs-text-muted" />
            <span className="flex-1 text-[14px] font-sans text-gs-text">{t('settings.notifications')}</span>
            <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
          </Link>
          <Link href="/settings/privacy" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-start">
            <Lock size={19} className="text-gs-text-muted" />
            <span className="flex-1 text-[14px] font-sans text-gs-text">{t('settings.privacy')}</span>
            <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
          </Link>
          <Link href="/settings/business" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-start">
            <Store size={19} className="text-gs-text-muted" />
            <span className="flex-1 text-[14px] font-sans text-gs-text">{t('settings.business')}</span>
            <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
          </Link>
          {committeeAdminId && (
            <Link href="/settings/committee" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-start">
              <ClipboardList size={19} className="text-gs-text-muted" />
              <span className="flex-1 text-[14px] font-sans text-gs-text">{t('settings.committee')}</span>
              <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
            </Link>
          )}
          <Link href="/settings/storage" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-start">
            <HardDrive size={19} className="text-gs-text-muted" />
            <span className="flex-1 text-[14px] font-sans text-gs-text">{t('settings.storageAndData')}</span>
            <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
          </Link>
          <Link href="/settings/accessibility" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-start">
            <Accessibility size={19} className="text-gs-text-muted" />
            <span className="flex-1 text-[14px] font-sans text-gs-text">{t('settings.accessibility')}</span>
            <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
          </Link>
          <div>
            <button onClick={() => setShowLangPicker((v) => !v)} className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-start">
              <Languages size={19} className="text-gs-text-muted" />
              <span className="flex-1 text-[14px] font-sans text-gs-text">{t('settings.language')}</span>
              <span className="text-[12.5px] text-gs-text-muted">{lang === 'ur' ? t('language.urdu') : t('language.english')}</span>
              <ChevronRight size={16} className={`text-gs-text-muted shrink-0 transition-transform ${showLangPicker ? 'rotate-90' : ''}`} />
            </button>
            {showLangPicker && (
              <div className="pb-1">
                <button
                  onClick={() => setLang('en')}
                  className={`w-full flex items-center justify-between gap-3 ps-14 pe-5 py-2.5 cursor-pointer text-start text-[13.5px] font-sans ${lang === 'en' ? 'text-gs-primary font-semibold' : 'text-gs-text-muted'}`}
                >
                  {t('language.english')}
                </button>
                <button
                  onClick={() => setLang('ur')}
                  className={`w-full flex items-center justify-between gap-3 ps-14 pe-5 py-2.5 cursor-pointer text-start text-[13.5px] font-sans ${lang === 'ur' ? 'text-gs-primary font-semibold' : 'text-gs-text-muted'}`}
                >
                  {t('language.urdu')}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-gs-border mt-2">
          <button onClick={invite} className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-start">
            <Share2 size={19} className="text-gs-text-muted" />
            <span className="text-[14px] font-sans text-gs-text">{t('settings.inviteFriend')}</span>
          </button>
          <Link href="/settings/help" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-start">
            <HelpCircle size={19} className="text-gs-text-muted" />
            <span className="flex-1 text-[14px] font-sans text-gs-text">{t('settings.helpAndFeedback')}</span>
            <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
          </Link>
          <button className="w-full flex items-center justify-between gap-3 px-5 py-3.5 cursor-default text-start">
            <span className="flex items-center gap-3">
              <Info size={19} className="text-gs-text-muted" />
              <span className="text-[14px] font-sans text-gs-text">{t('settings.about')}</span>
            </span>
            <span className="text-[12.5px] text-gs-text-muted">v{APP_VERSION}</span>
          </button>
        </div>

        <div className="border-t border-gs-border mt-2">
          <button
            onClick={logOut}
            disabled={loggingOut}
            className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-start disabled:opacity-50"
          >
            <LogOut size={19} className="text-red-500" />
            <span className="text-[14px] font-sans text-red-500">{loggingOut ? t('settings.loggingOut') : t('settings.logOut')}</span>
          </button>
        </div>
      </div>

      <BottomNav />
    </div>
  )
}
