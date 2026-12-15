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

export function usePushNotifications(owner: { portalUserId?: string | null; adminUserId?: string | null } | null) {
  const registered = useRef(false)
  const pendingToken = useRef<{ resolve: (token: string) => void; reject: () => void } | null>(null)

  useEffect(() => {
    if (!isNativeAndroid() || !owner || (!owner.portalUserId && !owner.adminUserId) || registered.current) return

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
