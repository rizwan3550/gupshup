import { NextResponse } from 'next/server'
import { APK_DOWNLOAD_URL, APK_VERSION } from '@/lib/appDownload'

// Same proxy as dhab-pari's own api/download-apk/route.ts, and for the same
// reason: explicitly set Content-Type/Content-Disposition here rather than
// trust Supabase Storage's own object metadata, since an APK's raw bytes
// (a ZIP signature) get mis-sniffed as a .zip download by some Android
// browsers when those headers are missing.
export async function GET() {
  const upstream = await fetch(APK_DOWNLOAD_URL, { cache: 'no-store' })
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json({ error: 'APK not found' }, { status: 502 })
  }
  return new NextResponse(upstream.body, {
    headers: {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': `attachment; filename="gupshup-v${APK_VERSION}.apk"`,
      'Cache-Control': 'no-store',
    },
  })
}
