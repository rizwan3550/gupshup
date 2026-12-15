'use client'
import { useEffect } from 'react'

// Matches the app's dark theme -- the <meta name="theme-color"> in
// layout.tsx only affects browser/PWA chrome, never a native WebView's
// actual status bar, so without this the status bar stays whatever
// default color Android/the OS theme gives it (the mismatched gray strip
// seen in a real device screenshot).
export function StatusBarSetup() {
  useEffect(() => {
    (async () => {
      const { Capacitor } = await import('@capacitor/core')
      if (!Capacitor.isNativePlatform()) return
      const { StatusBar, Style } = await import('@capacitor/status-bar')
      await StatusBar.setBackgroundColor({ color: '#111b21' })
      await StatusBar.setStyle({ style: Style.Dark })
    })()
  }, [])

  return null
}
