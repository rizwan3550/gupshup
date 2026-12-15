import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { hashableContactHashes } from '@/lib/phoneHash'

export interface DeviceContact { id: string; name: string; phones: string[] }
export interface Match { hash: string; user_id: string; name: string; is_portal: boolean; avatar_url: string | null }

// Extracted from src/app/contacts/page.tsx so group-member pickers can
// reuse the same device-contact-scan-and-match flow instead of only
// offering a typed name search. Nothing is uploaded or stored -- numbers
// are hashed on-device and only the hashes are ever sent.
export function useContactMatches() {
  const supabase = createClient()
  const [isNative, setIsNative] = useState<boolean | null>(null)
  const [status, setStatus] = useState<'idle' | 'asking' | 'loading' | 'done' | 'denied' | 'error'>('idle')
  const [errorDetail, setErrorDetail] = useState<string | null>(null)
  const [contacts, setContacts] = useState<DeviceContact[]>([])
  const [matchByContact, setMatchByContact] = useState<Map<string, Match>>(new Map())

  useEffect(() => {
    import('@capacitor/core').then(({ Capacitor }) => setIsNative(Capacitor.isNativePlatform()))
  }, [])

  const scan = async () => {
    setStatus('asking')
    try {
      const { Contacts } = await import('@capacitor-community/contacts')
      const perm = await Contacts.requestPermissions()
      if (perm.contacts !== 'granted') { setStatus('denied'); return }

      setStatus('loading')
      const { contacts: raw } = await Contacts.getContacts({ projection: { name: true, phones: true } })
      const device: DeviceContact[] = raw
        .map((c) => ({
          id: c.contactId,
          name: c.name?.display ?? 'Unknown',
          phones: (c.phones ?? []).map((p) => p.number).filter((n): n is string => !!n),
        }))
        .filter((c) => c.phones.length > 0)
      setContacts(device)

      // Every phone's own normalized+hashed number, mapped back to which
      // contact(s) it belongs to, so a match found by hash alone can still
      // be attributed to the right row(s) in the rendered list.
      const hashToContactIds = new Map<string, string[]>()
      for (const c of device) {
        const hashes = await hashableContactHashes(c.phones)
        for (const h of hashes) hashToContactIds.set(h, [...(hashToContactIds.get(h) ?? []), c.id])
      }
      const allHashes = [...hashToContactIds.keys()]

      // Batched -- a large address book can easily be a few thousand
      // numbers once every contact's multiple phones are counted.
      const CHUNK = 500
      const matches: Match[] = []
      for (let i = 0; i < allHashes.length; i += CHUNK) {
        const { data, error } = await supabase.rpc('match_contacts_bulk', { p_hashes: allHashes.slice(i, i + CHUNK) })
        if (error) throw error
        matches.push(...((data ?? []) as Match[]))
      }

      const byContact = new Map<string, Match>()
      for (const m of matches) {
        for (const contactId of hashToContactIds.get(m.hash) ?? []) byContact.set(contactId, m)
      }
      setMatchByContact(byContact)
      setStatus('done')
    } catch (e) {
      console.error('[useContactMatches] scan failed', e)
      setErrorDetail(e instanceof Error ? `${e.name}: ${e.message}` : JSON.stringify(e))
      setStatus('error')
    }
  }

  return { isNative, status, errorDetail, contacts, matchByContact, scan }
}
