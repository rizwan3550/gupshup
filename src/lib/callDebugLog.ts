import { createClient } from '@/lib/supabase/client'

// TEMP diagnostic: console.log never reaches logcat in a release APK --
// Capacitor's loggingBehavior defaults to "debug" (off unless the build
// itself is a debug build), so WebView console piping is silently a
// no-op here. Writing straight to the DB works regardless of that
// setting. Remove this file and all call sites once the real cause of
// the missed-accept bug is found and fixed.
export function callDebugLog(msg: string, data?: unknown) {
  try {
    createClient().from('_call_debug_log').insert({ msg, data: data === undefined ? null : data }).then(() => {})
  } catch {
    // best-effort only
  }
}
