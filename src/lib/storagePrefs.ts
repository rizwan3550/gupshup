// Device-local media auto-download preferences (Settings > Storage and
// data), mirroring WhatsApp's Wi-Fi / Mobile data split. Two honest
// simplifications vs. WhatsApp's own screen:
// - No separate "Roaming" row: the web platform has no reliable way to
//   tell a roaming cellular connection from a normal one, so roaming
//   would just be a second toggle that silently never applies. Roaming
//   uses the Mobile data settings.
// - No "Video" row: GupShup has no video-message attachment kind (only
//   photos, voice notes, and documents), so this matrix has three rows,
//   not WhatsApp's four.

export type NetworkKind = 'wifi' | 'cellular'
export type MediaCategory = 'photos' | 'voice' | 'documents'
export type StoragePrefs = Record<NetworkKind, Record<MediaCategory, boolean>>

const STORAGE_KEY = 'gs_storage_prefs_v1'

const DEFAULTS: StoragePrefs = {
  wifi: { photos: true, voice: true, documents: true },
  cellular: { photos: true, voice: true, documents: false },
}

export function getStoragePrefs(): StoragePrefs {
  if (typeof window === 'undefined') return DEFAULTS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULTS
    const parsed = JSON.parse(raw) as Partial<StoragePrefs>
    return {
      wifi: { ...DEFAULTS.wifi, ...parsed.wifi },
      cellular: { ...DEFAULTS.cellular, ...parsed.cellular },
    }
  } catch {
    return DEFAULTS
  }
}

export function setStoragePref(network: NetworkKind, category: MediaCategory, value: boolean) {
  if (typeof window === 'undefined') return
  const cur = getStoragePrefs()
  cur[network][category] = value
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cur))
}

// Best-effort network type via the (non-standard, Chromium-only)
// Network Information API, which Android WebView does expose. Falls
// back to "wifi" when it can't tell -- the safer default for not
// annoying someone on a good connection with unnecessary tap-to-download
// prompts.
export function getNetworkKind(): NetworkKind {
  if (typeof navigator === 'undefined') return 'wifi'
  const conn = (navigator as unknown as { connection?: { type?: string; effectiveType?: string } }).connection
  if (!conn) return 'wifi'
  if (conn.type === 'cellular') return 'cellular'
  if (conn.type === 'wifi' || conn.type === 'ethernet') return 'wifi'
  return 'wifi'
}

export function shouldAutoDownload(category: MediaCategory): boolean {
  const prefs = getStoragePrefs()
  return prefs[getNetworkKind()][category]
}

export const MEDIA_CATEGORY_LABEL: Record<MediaCategory, string> = {
  photos: 'Photos',
  voice: 'Voice messages',
  documents: 'Documents',
}
