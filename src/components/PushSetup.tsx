'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { usePushNotifications } from '@/hooks/usePushNotifications'

// Mounted once in layout.tsx. Registers this device for push (silently,
// no UI) and, separately, deep-links a tapped notification to the exact
// conversation via the `link` field set server-side in
// notify_gupshup_push() -- mirrors dhab-pari's own NativePushNavigator.
export function PushSetup() {
  const router = useRouter()
  const { portalUserId, committeeAdminId } = useMyIdentity()
  usePushNotifications({ portalUserId, adminUserId: committeeAdminId })

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const sub = PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const link = action.notification.data?.link
      if (typeof link === 'string') router.push(link)
    })
    return () => { sub.then((h) => h.remove()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}
