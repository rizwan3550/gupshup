// Small set of short, synthesized notification tones -- no bundled audio
// files needed, generated on the fly via the Web Audio API. Lets the
// Notifications settings page offer a real, distinct-sounding tone per
// category without shipping new APK assets for this pass.

export const TONES = [
  { id: 'default', label: 'Default' },
  { id: 'chime', label: 'Chime' },
  { id: 'ping', label: 'Ping' },
  { id: 'marimba', label: 'Marimba' },
  { id: 'none', label: 'None' },
] as const

export type ToneId = (typeof TONES)[number]['id']

const NOTES: Record<Exclude<ToneId, 'none'>, number[]> = {
  default: [880, 1108.73],
  chime: [1046.5, 1318.51, 1567.98],
  ping: [1760],
  marimba: [523.25, 659.25, 783.99, 1046.5],
}

export function playTone(id: ToneId) {
  if (id === 'none' || typeof window === 'undefined') return
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return
  const ctx = new Ctx()
  let t = ctx.currentTime
  for (const freq of NOTES[id]) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.25)
    t += 0.12
  }
  setTimeout(() => ctx.close(), 900)
}

const STORAGE_PREFIX = 'gs_tone:'

export function getStoredTone(category: 'messages' | 'groups' | 'calls'): ToneId {
  if (typeof window === 'undefined') return 'default'
  const v = window.localStorage.getItem(STORAGE_PREFIX + category)
  return (TONES.find((t) => t.id === v)?.id ?? 'default') as ToneId
}

export function setStoredTone(category: 'messages' | 'groups' | 'calls', id: ToneId) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(STORAGE_PREFIX + category, id)
}
