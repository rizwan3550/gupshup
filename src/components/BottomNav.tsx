'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MessageCircle, UsersRound, Settings, Circle } from 'lucide-react'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import type { TranslationKey } from '@/lib/i18n/translations'

const TABS: { href: string; labelKey: TranslationKey; icon: typeof MessageCircle }[] = [
  { href: '/', labelKey: 'nav.chats', icon: MessageCircle },
  { href: '/status', labelKey: 'nav.status', icon: Circle },
  { href: '/community', labelKey: 'nav.community', icon: UsersRound },
  { href: '/settings', labelKey: 'nav.settings', icon: Settings },
]

export function BottomNav() {
  const pathname = usePathname()
  const { t } = useLanguage()
  return (
    <div className="fixed bottom-0 left-0 right-0 bg-gs-surface border-t border-gs-border flex items-stretch z-50 pb-[env(safe-area-inset-bottom,0px)]">
      <div className="max-w-md mx-auto w-full flex items-stretch">
        {TABS.map(({ href, labelKey, icon: Icon }) => {
          const active = pathname === href
          return (
            <Link
              key={href}
              href={href}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 ${active ? 'text-gs-primary' : 'text-gs-text-muted'}`}
            >
              <Icon size={22} />
              <span className="text-[11px] font-sans">{t(labelKey)}</span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
