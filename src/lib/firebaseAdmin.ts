import { cert, getApps, initializeApp, type App } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'

// GupShup's own Firebase project -- a real FCM device token is tied to
// one specific app+Firebase-project pairing, so this can't be dhab-pari's
// own firebaseAdmin.ts/project even though the two apps share a database.
let app: App | null = null

export function getFirebaseAdminApp(): App | null {
  const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env
  if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) return null
  if (app) return app
  const existing = getApps()[0]
  if (existing) { app = existing; return app }
  app = initializeApp({
    credential: cert({
      projectId: FIREBASE_PROJECT_ID,
      clientEmail: FIREBASE_CLIENT_EMAIL,
      privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }),
  })
  return app
}

export function getFirebaseMessaging() {
  const a = getFirebaseAdminApp()
  return a ? getMessaging(a) : null
}
