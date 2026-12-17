'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  getStoragePrefs, setStoragePref,
  type NetworkKind, type MediaCategory, type StoragePrefs,
} from '@/lib/storagePrefs'
import { BackIcon } from '@/components/BackIcon'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import type { TranslationKey } from '@/lib/i18n/translations'

const NETWORKS: { key: NetworkKind; titleKey: TranslationKey; blurbKey: TranslationKey }[] = [
  { key: 'wifi', titleKey: 'storage.wifi', blurbKey: 'storage.wifiBlurb' },
  { key: 'cellular', titleKey: 'storage.cellular', blurbKey: 'storage.cellularBlurb' },
]
const CATEGORIES: MediaCategory[] = ['photos', 'voice', 'documents']
const MEDIA_CATEGORY_KEY: Record<MediaCategory, TranslationKey> = {
  photos: 'media.photos',
  voice: 'media.voice',
  documents: 'media.documents',
}

function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button onClick={onToggle} className="shrink-0 cursor-pointer">
      <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-gs-primary' : 'bg-gs-surface-2'}`}>
        <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${on ? 'translate-x-5' : 'translate-x-1'}`} />
      </span>
    </button>
  )
}

export default function StorageSettingsPage() {
  const { t } = useLanguage()
  const [prefs, setPrefs] = useState<StoragePrefs | null>(null)

  useEffect(() => { setPrefs(getStoragePrefs()) }, [])

  const toggle = (network: NetworkKind, category: MediaCategory) => {
    setPrefs((cur) => {
      if (!cur) return cur
      const next = !cur[network][category]
      setStoragePref(network, category, next)
      return { ...cur, [network]: { ...cur[network], [category]: next } }
    })
  }

  if (!prefs) return null

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="flex items-center gap-3 px-5 pt-5 pb-3 shrink-0">
        <Link href="/settings" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="text-xl font-bold text-gs-text">{t('storage.title')}</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-20">
        <p className="px-5 pt-1 pb-3 text-[12.5px] font-sans text-gs-text-muted leading-relaxed">{t('storage.blurb')}</p>
        {NETWORKS.map(({ key, titleKey, blurbKey }) => (
          <div key={key} className="border-t border-gs-border">
            <div className="px-5 pt-4 pb-1">
              <p className="text-[12px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide">{t(titleKey)}</p>
              <p className="text-[12px] font-sans text-gs-text-muted">{t(blurbKey)}</p>
            </div>
            {CATEGORIES.map((cat) => (
              <div key={cat} className="flex items-center gap-3 px-5 py-3">
                <span className="flex-1 text-[14px] font-sans text-gs-text">{t(MEDIA_CATEGORY_KEY[cat])}</span>
                <Toggle on={prefs[key][cat]} onToggle={() => toggle(key, cat)} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
