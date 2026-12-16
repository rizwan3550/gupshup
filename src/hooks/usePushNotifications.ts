'use client'
import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { createClient } from '@/lib/supabase/client'

// Native-Android-only (unlike dhab-pari's own hook, this has no Web Push
// branch -- GupShup's primary surface is the installed app, not the
// browser). Registers automatically once an identity is known -- no
// "enable notifications" button to tap, same as WhatsApp just asking the
// OS permission dialog on first open.
const isNativeAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'

// GupShup has no Firebase project yet (parked pending the user's Firebase
// console handoff -- see migration 1059's own header). Without a
// google-services.json, there is no native FirebaseApp instance, and
// PushNotifications.register() calls straight into
// FirebaseMessaging.getInstance() on the native side -- which throws
// IllegalStateException synchronously on Capacitor's own "CapacitorPlugins"
// handler thread, outside any JS try/catch, and crashes the whole app
// (confirmed via a real-device logcat crash trace, not a guess). Flip this
// to true only once google-services.json actually exists in android/app/.
const PUSH_NOTIFICATIONS_READY = false

export function usePushNotifications(owner: { portalUserId?: string | null; adminUserId?: string | null } | null) {
  const registered = useRef(false)
  const pendingToken = useRef<{ resolve: (token: string) => void; reject: () => void } | null>(null)

  useEffect(() => {
    if (!PUSH_NOTIFICATIONS_READY || !isNativeAndroid() || !owner || (!owner.portalUserId && !owner.adminUserId) || registered.current) return

    const regSub = PushNotifications.addListener('registration', (token) => pendingToken.current?.resolve(token.value))
    const errSub = PushNotifications.addListener('registrationError', () => pendingToken.current?.reject())

    ;(async () => {
      try {
        const { receive } = await PushNotifications.requestPermissions()
        if (receive !== 'granted') return

        const token = await new Promise<string>((resolve, reject) => {
          pendingToken.current = { resolve, reject }
          PushNotifications.register().catch(reject)
        })

        const supabase = createClient()
        const { error } = await supabase.from('gupshup_fcm_tokens').upsert({
          portal_user_id: owner.portalUserId ?? null,
          admin_user_id: owner.adminUserId ?? null,
          token,
        }, { onConflict: 'tenant_id,token' })
        if (!error) registered.current = true
      } catch {
        // Push is optional -- silently skip on any failure (permission
        // denied, registration error, offline, etc).
      } finally {
        pendingToken.current = null
      }
    })()

    return () => { regSub.then((h) => h.remove()); errSub.then((h) => h.remove()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner?.portalUserId, owner?.adminUserId])
}
