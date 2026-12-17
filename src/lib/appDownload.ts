// Same pattern as dhab-pari's own src/lib/appDownload.ts -- both apps
// share one Supabase project, so this reuses the same public `attachments`
// Storage bucket rather than standing up a second one. See that file for
// the full history of why: versioned filename (not a query-string cache-
// buster -- a carrier proxy/CDN/browser cache can coalesce by path alone)
// and a proxy route (api/download-apk) that sets Content-Type/
// Content-Disposition explicitly, since some Android browsers sniff an
// APK's raw ZIP-signature bytes and save it as a .zip when those headers
// are missing from the Storage object itself.
//
// Bump this (and android/app/build.gradle's versionCode/versionName
// together) on every rebuild, uploading to the new `app/gupshup-v${N}.apk`
// path rather than overwriting the old one.
export const APK_VERSION = 11
export const APK_DOWNLOAD_URL = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/attachments/app/gupshup-v${APK_VERSION}.apk`
export const APK_PROXY_URL = '/api/download-apk'
