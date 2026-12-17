import { NextResponse } from 'next/server'

// Mints a short-lived TURN credential server-side so the actual Metered
// secret key (account-wide: create/list/delete credentials, usage stats)
// never reaches the browser -- not even the narrower "credential API key"
// Metered says is safe for front-end use. Two-step dance per Metered's own
// rotating-credentials guide: POST creates a time-limited credential and
// returns its scoped apiKey, then GET on that apiKey returns the actual
// ICE server list. Both calls happen here; the client only ever sees the
// final iceServers array.
export async function GET() {
  const domain = process.env.METERED_TURN_DOMAIN
  const secretKey = process.env.METERED_TURN_SECRET_KEY
  if (!domain || !secretKey) return NextResponse.json({ iceServers: [] })

  try {
    const createRes = await fetch(`https://${domain}/api/v1/turn/credential?secretKey=${secretKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiryInSeconds: 3600, label: 'gupshup-call' }),
      cache: 'no-store',
    })
    if (!createRes.ok) return NextResponse.json({ iceServers: [] })
    const credential = (await createRes.json()) as { apiKey?: string }
    if (!credential.apiKey) return NextResponse.json({ iceServers: [] })

    const iceRes = await fetch(`https://${domain}/api/v1/turn/credentials?apiKey=${credential.apiKey}`, { cache: 'no-store' })
    if (!iceRes.ok) return NextResponse.json({ iceServers: [] })
    const iceServers = await iceRes.json()
    return NextResponse.json({ iceServers: Array.isArray(iceServers) ? iceServers : [] })
  } catch {
    return NextResponse.json({ iceServers: [] })
  }
}
