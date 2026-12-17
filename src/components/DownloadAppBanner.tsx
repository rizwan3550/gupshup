'use client'
import { useEffect, useState } from 'react'
import { Download, Smartphone, Share } from 'lucide-react'
import { APK_PROXY_URL } from '@/lib/appDownload'
import { useLanguage } from '@/lib/i18n/LanguageContext'

// Same pattern as dhab-pari's own DownloadAppBanner.tsx: hide this when the
// page is already running inside the native app itself (Capacitor.
// isNativePlatform()) -- someone there obviously has it installed already --
// and show iOS users "Add to Home Screen" instructions instead of an APK
// link that does nothing on their phone.
export function DownloadAppBanner() {
  const { t } = useLanguage()
  const [isIos, setIsIos] = useState(false)
  const [isNative, setIsNative] = useState(false)

  useEffect(() => {
    const ua = window.navigator.userAgent
    setIsIos(/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
    import('@capacitor/core').then(({ Capacitor }) => setIsNative(Capacitor.isNativePlatform()))
  }, [])

  if (isNative) return null

  return (
    <div className="flex items-start gap-3 bg-gs-primary/5 border border-gs-primary/20 rounded-2xl px-4 py-3 mb-4">
      <div className="shrink-0 w-9 h-9 rounded-full bg-gs-primary text-white flex items-center justify-center"><Smartphone size={17} /></div>
      {isIos ? (
        <div className="min-w-0 flex-1">
          <p className="font-sans text-[13px] font-bold text-gs-text">{t('download.installTitle')}</p>
          <p className="font-sans text-[11.5px] text-gs-text-muted leading-relaxed mt-0.5">
            {t('download.iosHintPrefix')} <Share size={11} className="inline align-[-1px] mx-0.5" /> {t('download.iosHintSuffix')}
          </p>
        </div>
      ) : (
        <div className="min-w-0 flex-1 flex items-center justify-between gap-2 flex-wrap">
          <div>
            <p className="font-sans text-[13px] font-bold text-gs-text">{t('download.installTitle')}</p>
            <p className="font-sans text-[11.5px] text-gs-text-muted">{t('download.androidHint')}</p>
          </div>
          <a href={APK_PROXY_URL} download className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg font-sans text-[12px] font-bold cursor-pointer bg-gs-primary text-white">
            <Download size={13} /> {t('download.downloadButton')}
          </a>
        </div>
      )}
    </div>
  )
}
