// Must stay byte-for-byte consistent with phone_core_digits() in
// dhab-pari's supabase/migrations/1057_contact_discovery.sql -- strip to
// digits, then drop a leading country code (92) or trunk prefix (0), same
// as the existing single-candidate donor-matching rule this mirrors.
export function phoneCoreDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('92')) return digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1)
  return digits
}

// SHA-256 hex digest via the Web Crypto API -- available in both a secure
// browser context and Capacitor's WebView. Raw phone numbers never leave
// the device; only this hash does.
export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

// A contact's hash is only meaningful once normalized to >= 7 digits,
// mirroring the same guard the generated DB column uses -- otherwise a
// blank/garbage number would hash to a fixed, meaningless value.
export async function hashableContactHashes(phoneNumbers: string[]): Promise<string[]> {
  const cores = phoneNumbers.map(phoneCoreDigits).filter((d) => d.length >= 7)
  return Promise.all(cores.map(sha256Hex))
}
