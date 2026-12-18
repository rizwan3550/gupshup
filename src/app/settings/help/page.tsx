'use client'
import Link from 'next/link'
import { BackIcon } from '@/components/BackIcon'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import type { TranslationKey } from '@/lib/i18n/translations'

const FAQ_KEYS: { q: TranslationKey; a: TranslationKey }[] = [
  { q: 'help.faqEncryptionQ', a: 'help.faqEncryptionA' },
  { q: 'help.faqAddMemberQ', a: 'help.faqAddMemberA' },
  { q: 'help.faqCallsQ', a: 'help.faqCallsA' },
  { q: 'help.faqNotificationsQ', a: 'help.faqNotificationsA' },
]

export default function HelpSettingsPage() {
  const { t } = useLanguage()

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="flex items-center gap-3 px-5 pt-5 pb-3 shrink-0">
        <Link href="/settings" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="text-xl font-bold text-gs-text">{t('settings.helpAndFeedback')}</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-20 px-5">
        <p className="text-[13.5px] font-sans text-gs-text-muted leading-relaxed pt-2 pb-4">{t('help.intro')}</p>

        <div className="flex flex-col gap-4">
          {FAQ_KEYS.map(({ q, a }) => (
            <div key={q} className="bg-gs-surface border border-gs-border rounded-2xl p-4">
              <p className="text-[14px] font-sans font-semibold text-gs-text mb-1">{t(q)}</p>
              <p className="text-[13px] font-sans text-gs-text-muted leading-relaxed">{t(a)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
