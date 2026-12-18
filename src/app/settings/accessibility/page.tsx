'use client'
import Link from 'next/link'
import { BackIcon } from '@/components/BackIcon'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import { useAccessibility } from '@/lib/a11y/AccessibilityContext'

function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button onClick={onToggle} className="shrink-0 cursor-pointer">
      <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-gs-primary' : 'bg-gs-surface-2'}`}>
        <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${on ? 'translate-x-5' : 'translate-x-1'}`} />
      </span>
    </button>
  )
}

export default function AccessibilitySettingsPage() {
  const { t } = useLanguage()
  const { highContrast, setHighContrast, reducedMotion, setReducedMotion } = useAccessibility()

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="flex items-center gap-3 px-5 pt-5 pb-3 shrink-0">
        <Link href="/settings" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="text-xl font-bold text-gs-text">{t('accessibility.title')}</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-20">
        <div className="border-t border-gs-border">
          <div className="flex items-center gap-3 px-5 py-3.5">
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-sans text-gs-text">{t('accessibility.highContrast')}</p>
              <p className="text-[12px] font-sans text-gs-text-muted">{t('accessibility.highContrastHint')}</p>
            </div>
            <Toggle on={highContrast} onToggle={() => setHighContrast(!highContrast)} />
          </div>
          <div className="flex items-center gap-3 px-5 py-3.5 border-t border-gs-border">
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-sans text-gs-text">{t('accessibility.reducedMotion')}</p>
              <p className="text-[12px] font-sans text-gs-text-muted">{t('accessibility.reducedMotionHint')}</p>
            </div>
            <Toggle on={reducedMotion} onToggle={() => setReducedMotion(!reducedMotion)} />
          </div>
        </div>
      </div>
    </div>
  )
}
