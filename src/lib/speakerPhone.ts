import { registerPlugin, Capacitor } from '@capacitor/core'

interface SpeakerPhonePluginApi {
  setSpeakerphoneOn(options: { on: boolean }): Promise<{ value: boolean }>
  reset(): Promise<void>
}

// Backed by a small custom native plugin (android/.../SpeakerPhonePlugin.java)
// -- setSinkId() from plain web APIs can't actually flip the speakerphone
// on most Android WebViews, since it only works where the OS exposes a
// distinctly labeled "Speaker"/"Earpiece" output device, which many real
// phones don't. This only exists on native Android; the browser build of
// GupShup (gupshup.dhabpari.com in a plain tab) has no such plugin to talk
// to, so every call here is a guarded no-op there.
const SpeakerPhone = Capacitor.isNativePlatform() ? registerPlugin<SpeakerPhonePluginApi>('SpeakerPhone') : null

export function setNativeSpeakerphone(on: boolean) {
  SpeakerPhone?.setSpeakerphoneOn({ on }).catch(() => {})
}

export function resetNativeAudioRoute() {
  SpeakerPhone?.reset().catch(() => {})
}
