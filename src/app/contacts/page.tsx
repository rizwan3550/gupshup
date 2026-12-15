'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Users, CheckCircle2, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { hashableContactHashes } from '@/lib/phoneHash'
import { friendlyError } from '@/lib/errors'
import { Avatar } from '@/components/Avatar'

interface DeviceContact { id: string; name: string; phones: string[] }
interface Match { hash: string; user_id: string; name: string; is_portal: boolean; avatar_url: string | null }

export default function ContactsPage() {
  const supabase = createClient()
  const router = useRouter()
  const { loading: userLoading, loggedIn } = useMyIdentity()
  const [isNative, setIsNative] = useState<boolean | null>(null)
  const [status, setStatus] = useState<'idle' | 'asking' | 'loading' | 'done' | 'denied' | 'error'>('idle')
  const [errorDetail, setErrorDetail] = useState<string | null>(null)
  const [contacts, setContacts] = useState<DeviceContact[]>([])
  const [matchByContact, setMatchByContact] = useState<Map<string, Match>>(new Map())
  const [starting, setStarting] = useState<string | null>(null)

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
      console.error('[contacts] scan failed', e)
      setErrorDetail(e instanceof Error ? `${e.name}: ${e.message}` : JSON.stringify(e))
      setStatus('error')
    }
  }

  const invite = (c: DeviceContact) => {
    const phone = c.phones[0]
    const text = "Join me on GupShup — our village's own chat app: https://gupshup.dhabpari.com"
    window.location.href = `sms:${phone}?body=${encodeURIComponent(text)}`
  }

  const message = async (match: Match) => {
    if (starting) return
    setStarting(match.user_id)
    try {
      const { data, error } = await supabase.rpc('find_or_create_dm', {
        p_target_portal_user_id: match.is_portal ? match.user_id : null,
        p_target_admin_user_id: match.is_portal ? null : match.user_id,
      })
      if (error) throw error
      router.push(`/chats/dm/${data}`)
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setStarting(null)
    }
  }

  if (userLoading || isNative === null) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-slate-500 px-6 text-center">You need an account to use Contacts.</div>

  const sorted = [...contacts].sort((a, b) => {
    const am = matchByContact.has(a.id), bm = matchByContact.has(b.id)
    if (am !== bm) return am ? -1 : 1
    return a.name.localeCompare(b.name)
  })

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/" className="text-slate-500 hover:text-slate-700"><ArrowLeft size={20} /></Link>
        <Users size={18} className="text-gs-primary" />
        <h1 className="font-bold text-slate-800">Contacts</h1>
      </div>

      {!isNative ? (
        <p className="text-slate-500 font-sans text-[13.5px] text-center py-16 px-4">
          Checking your contacts against GupShup needs the installed app (not just the browser) —
          install it from the home screen, then come back here.
        </p>
      ) : status === 'idle' ? (
        <div className="text-center py-16 px-4 flex flex-col items-center gap-3">
          <p className="text-slate-500 font-sans text-[13.5px] max-w-xs">
            GupShup can check your phone contacts and show which ones already have a village account —
            nothing is uploaded or stored, your numbers are only ever checked, never saved anywhere.
          </p>
          <button onClick={scan} className="bg-gs-primary text-white rounded-xl px-5 py-2.5 font-semibold cursor-pointer">
            Check my contacts
          </button>
        </div>
      ) : status === 'asking' || status === 'loading' ? (
        <div className="py-16 flex justify-center"><LoadingDots /></div>
      ) : status === 'denied' ? (
        <p className="text-slate-500 font-sans text-[13.5px] text-center py-16 px-4">
          Contacts permission was denied — enable it in the phone&apos;s app settings for GupShup to check your contacts.
        </p>
      ) : status === 'error' ? (
        <div className="text-center py-16 px-4 flex flex-col items-center gap-2">
          <p className="text-slate-500 font-sans text-[13.5px]">Something went wrong reading your contacts.</p>
          {errorDetail && <p className="text-red-500 font-sans text-[11.5px] max-w-xs break-words">{errorDetail}</p>}
          <button onClick={scan} className="mt-2 text-gs-primary font-sans text-[13px] font-semibold cursor-pointer">Try again</button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {sorted.map((c) => {
            const match = matchByContact.get(c.id)
            return (
              <div key={c.id} className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar url={match?.avatar_url} name={c.name} size={38} />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{c.name}</p>
                    <p className="text-[12.5px] text-slate-500 truncate">{c.phones[0]}</p>
                  </div>
                </div>
                {match ? (
                  <button
                    onClick={() => message(match)}
                    disabled={starting === match.user_id}
                    className="shrink-0 flex items-center gap-1.5 text-[12px] font-sans font-bold text-white bg-gs-primary rounded-full px-3 py-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 size={13} /> GupShup
                  </button>
                ) : (
                  <button
                    onClick={() => invite(c)}
                    className="shrink-0 flex items-center gap-1.5 text-[12px] font-sans font-semibold text-gs-primary border border-gs-primary/30 rounded-full px-3 py-1.5 cursor-pointer"
                  >
                    <Share2 size={13} /> Invite
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
