'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import {
  getStoragePrefs, setStoragePref, MEDIA_CATEGORY_LABEL,
  type NetworkKind, type MediaCategory, type StoragePrefs,
} from '@/lib/storagePrefs'

const NETWORKS: { key: NetworkKind; title: string; blurb: string }[] = [
  { key: 'wifi', title: 'Wi-Fi', blurb: 'When connected to Wi-Fi' },
  { key: 'cellular', title: 'Mobile data', blurb: 'When using mobile data (includes roaming)' },
]
const CATEGORIES: MediaCategory[] = ['photos', 'voice', 'documents']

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
        <Link href="/settings" className="text-gs-text-muted hover:text-gs-text"><ArrowLeft size={20} /></Link>
        <h1 className="text-xl font-bold text-gs-text">Storage and data</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-20">
        <p className="px-5 pt-1 pb-3 text-[12.5px] font-sans text-gs-text-muted leading-relaxed">
          Choose what downloads automatically when a photo, voice message, or document arrives in a chat.
          Anything turned off here can still be opened with a tap.
        </p>
        {NETWORKS.map(({ key, title, blurb }) => (
          <div key={key} className="border-t border-gs-border">
            <div className="px-5 pt-4 pb-1">
              <p className="text-[12px] font-sans font-semibold text-gs-text-muted uppercase tracking-wide">{title}</p>
              <p className="text-[12px] font-sans text-gs-text-muted">{blurb}</p>
            </div>
            {CATEGORIES.map((cat) => (
              <div key={cat} className="flex items-center gap-3 px-5 py-3">
                <span className="flex-1 text-[14px] font-sans text-gs-text">{MEDIA_CATEGORY_LABEL[cat]}</span>
                <Toggle on={prefs[key][cat]} onToggle={() => toggle(key, cat)} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
