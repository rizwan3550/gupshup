import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getFirebaseMessaging } from '@/lib/firebaseAdmin'

// Called by the dispatch_gupshup_push_notification() Postgres trigger
// (dhab-pari migration 1059) right after a row lands in
// gupshup_notifications. Same fire-and-forget contract as dhab-pari's own
// /api/push/dispatch (348/766): the trigger doesn't wait on this route's
// response. FCM-only, no Web Push -- GupShup's primary surface is the
// native Android app, not the browser, so Web Push's added complexity
// (VAPID keys, service worker subscriptions) isn't earning its keep here.

interface DispatchBody {
  table: 'gupshup_notifications'
  id: string
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get('authorization')
  if (auth !== `Bearer ${process.env.GUPSHUP_PUSH_TRIGGER_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let messaging: ReturnType<typeof getFirebaseMessaging>
  try {
    messaging = getFirebaseMessaging()
  } catch (err) {
    // initializeApp()/cert() throws synchronously on a malformed
    // FIREBASE_PRIVATE_KEY -- without this try/catch that crashes the
    // whole function with an empty 500 and no way to diagnose it.
    return NextResponse.json({ error: 'Firebase init failed', detail: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
  if (!messaging) {
    // Genuinely optional -- the trigger that calls this doesn't wait on
    // the response, so failing loudly here just skips this one delivery.
    return NextResponse.json({ error: 'Push notifications are not configured (missing Firebase env vars).' }, { status: 503 })
  }

  const { table, id } = (await req.json()) as DispatchBody
  if (table !== 'gupshup_notifications') {
    return NextResponse.json({ error: 'Unknown table' }, { status: 400 })
  }

  let supabase: ReturnType<typeof createAdminClient>
  try {
    supabase = createAdminClient()
  } catch (err) {
    // createSupabaseClient() throws synchronously when
    // SUPABASE_SERVICE_ROLE_KEY is missing -- same empty-500-crash shape
    // as the Firebase init error above.
    return NextResponse.json({ error: 'Supabase admin client init failed', detail: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
  // call_id/call_kind (dhab-pari migration 1079) might not have landed on
  // this database yet -- selecting them before the migration runs would
  // error out on every single dispatch, not just calls, since Postgres
  // rejects the whole query for an unknown column. Falling back to the
  // pre-1079 column set keeps every non-call notification working
  // regardless of migration order between this deploy and that one.
  let row: { id: string; title: string | null; body: string | null; link: string | null; portal_user_id: string | null; admin_user_id: string | null; event_type: string | null; call_id: string | null; call_kind: string | null } | null = null
  const { data: rowWithCallCols, error: rowError } = await supabase
    .from('gupshup_notifications')
    .select('id, title, body, link, portal_user_id, admin_user_id, event_type, call_id, call_kind')
    .eq('id', id)
    .maybeSingle()
  if (rowError) {
    const { data: rowLegacy, error: legacyError } = await supabase
      .from('gupshup_notifications')
      .select('id, title, body, link, portal_user_id, admin_user_id, event_type')
      .eq('id', id)
      .maybeSingle()
    if (legacyError) return NextResponse.json({ error: legacyError.message }, { status: 500 })
    row = rowLegacy ? { ...rowLegacy, call_id: null, call_kind: null } : null
  } else {
    row = rowWithCallCols
  }
  if (!row) return NextResponse.json({ ok: true, note: 'row not found' })

  const ownerColumn = row.portal_user_id ? 'portal_user_id' : 'admin_user_id'
  const recipientId = row.portal_user_id ?? row.admin_user_id

  const { data: tokens } = await supabase.from('gupshup_fcm_tokens').select('id, token').eq(ownerColumn, recipientId)
  if (!tokens?.length) return NextResponse.json({ ok: true, note: 'no subscriptions' })

  // Incoming calls need a *data-only* message (no `notification` key) so
  // Android always hands it to GupshupFirebaseMessagingService.onMessageReceived()
  // -- a mixed notification+data message only reaches app code once the
  // user taps the system tray entry, which defeats "ring while
  // backgrounded/killed". A short TTL means a call that already ended
  // before a flaky connection delivers the push just drops silently
  // instead of ringing a stale call.
  const isCall = row.event_type === 'call' && row.call_id
  const callerName = isCall ? (row.title ?? 'Someone').replace(/ is calling you$/, '') : null

  const results = await Promise.allSettled(
    tokens.map((t) =>
      messaging.send(
        isCall
          ? {
              token: t.token,
              data: {
                type: 'incoming_call',
                callId: row.call_id!,
                callKind: row.call_kind ?? 'voice',
                callerName: callerName ?? 'Someone',
                link: row.link ?? `/calls/${row.call_id}`,
              },
              android: { priority: 'high', ttl: 25000 },
            }
          : {
              token: t.token,
              notification: { title: row.title ?? '', body: row.body ?? '' },
              data: { link: row.link ?? '/' },
              android: { priority: 'high' },
            }
      ).catch(async (err) => {
        // The app was uninstalled or the token rotated -- this one is dead.
        if (err?.code === 'messaging/registration-token-not-registered' || err?.code === 'messaging/invalid-registration-token') {
          await supabase.from('gupshup_fcm_tokens').delete().eq('id', t.id)
        }
        throw err
      })
    )
  )

  return NextResponse.json({ ok: true, sent: results.filter((r) => r.status === 'fulfilled').length, failed: results.filter((r) => r.status === 'rejected').length })
}
