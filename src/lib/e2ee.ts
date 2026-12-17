'use client'
import type { SupabaseClient } from '@supabase/supabase-js'

// End-to-end encryption for GupShup DMs and private groups. Scheme:
//
// - Each DEVICE (not each account) has one long-term ECDH (P-256)
//   identity keypair, generated the first time this loads with no
//   existing one in that device's own IndexedDB -- a phone app and a
//   desktop browser are two separate storage profiles even against the
//   same origin and the same logged-in account, so using one account
//   from both produces two independent keypairs. The private key is
//   created non-extractable -- it is never exported, logged, or sent
//   anywhere, and WebCrypto itself refuses to let any code read its raw
//   bytes. Only the public key (as a JWK), tagged with this device's own
//   random device_id, is uploaded via upsert_my_e2e_public_key. An
//   account can have any number of registered devices at once.
// - Every message gets a fresh random AES-256-GCM content key. The
//   message body (and, for attachment messages, the file bytes and file
//   name) is encrypted with it. That content key is then wrapped once
//   per registered DEVICE of every current chat member -- including the
//   sender's own other devices -- using an AES-GCM key derived from
//   ECDH(my private key, their public key). ECDH is symmetric
//   (deriveKey(myPriv, theirPub) producing the same key as
//   deriveKey(theirPriv, myPub)), so the same wrapping key a sender uses
//   to wrap works for a recipient device to unwrap using the sender
//   device's public key. A device only ever reads back the one wrapped
//   copy made for its own device_id (get_chat_messages filters to it
//   server-side) -- it can't even attempt to unwrap a copy wrapped for a
//   sibling device.
// - Known, deliberate limitation: this is static-static ECDH (both
//   sides' long-term identity keys, no per-message ephemeral keys), not
//   a full double ratchet, so there's no forward secrecy. A compromised
//   private key can decrypt that device's past messages too. That's the
//   right tradeoff here -- a full ratchet is a much easier protocol to
//   get subtly wrong, and this still means the server never holds
//   readable content.
// - Not retroactive across the per-account -> per-device migration: a
//   message sent while only one device's key was registered for an
//   account stays wrapped for that one device only. There's no key
//   available to re-wrap already-sent ciphertext for a device that
//   hadn't registered yet at send time.

const DB_NAME = 'gupshup-e2ee'
const STORE_NAME = 'keys'
const IDENTITY_KEY_ID = 'identity'
const DEVICE_ID_KEY = 'deviceId'
const IDENTITY_PUBLISHED_KEY = 'identityPublished'

export interface RecipientKeyInfo {
  portalUserId: string | null
  adminUserId: string | null
  deviceId: string
  publicKeyJwk: JsonWebKey
}

export interface WrappedRecipientKey {
  recipient_portal_user_id: string | null
  recipient_admin_user_id: string | null
  recipient_device_id: string
  wrapped_key: string
  wrap_iv: string
  sender_public_key_jwk: JsonWebKey
}

export interface EncryptedPayload {
  bodyCiphertext: string
  bodyIv: string
  attachmentCiphertextBlob: Blob | null
  attachmentIv: string | null
  fileNameCiphertext: string | null
  fileNameIv: string | null
  recipientKeys: WrappedRecipientKey[]
}

export interface DecryptKeyMaterial {
  wrappedKey: string
  wrapIv: string
  senderPublicKeyJwk: JsonWebKey
}

function b64encode(buf: ArrayBuffer): string {
  let bin = ''
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

function b64decode(b64: string): ArrayBuffer {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

function randomIv(): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(12))
}

// --- IndexedDB identity key storage (browser-only) ---------------------

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).get(key)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

let deviceIdPromise: Promise<string> | null = null

// A random id generated once per browser/device storage profile and
// persisted forever alongside the identity key, so this device can be
// told apart from every other device the same account is used from (a
// phone app and a desktop browser are two different storage profiles
// even against the same origin/account). Never sent anywhere except as
// the key under which THIS device's public key is registered.
export function getMyDeviceId(): Promise<string> {
  if (!deviceIdPromise) {
    deviceIdPromise = (async () => {
      const existing = await idbGet<string>(DEVICE_ID_KEY)
      if (existing) return existing
      const id = crypto.randomUUID()
      await idbSet(DEVICE_ID_KEY, id)
      return id
    })()
  }
  return deviceIdPromise
}

let identityKeyPairPromise: Promise<CryptoKeyPair> | null = null

// Loads the on-device identity keypair, generating (and publishing) a
// new one the first time this device/browser profile is ever seen.
// Memoized in-module so repeated calls within a session don't keep
// hitting IndexedDB.
//
// Also (re)publishes under this device's own device_id whenever this
// device hasn't CONFIRMED publishing yet -- true for a brand new
// device, but also true, once, for every device that already had a
// keypair saved from before per-device registration existed
// (upsert_my_e2e_public_key used to key on account alone, so whichever
// device loaded this code most recently silently overwrote every other
// device's registration). This re-publish is what lets an
// already-affected device rejoin the multi-device key set without
// losing its existing identity key.
//
// Deliberately keyed on a separate "published" flag rather than on
// getMyDeviceId() having a stored id: that id is persisted as soon as
// it's generated, before the publish RPC call even runs, so using its
// mere presence as the "already done" signal meant a single failed
// upsert (e.g. a transient network error, or PostgREST's schema cache
// not having caught up yet right after a migration) would permanently
// wedge this device -- it'd keep seeing a locally-stored device id on
// every future load and never retry publishing it, forever claiming a
// device_id the server never actually received. Confirmed happening
// live. The published flag is only written after the RPC call has
// actually succeeded, so any failed attempt gets retried on next load.
export function getIdentityKeyPair(supabase: SupabaseClient): Promise<CryptoKeyPair> {
  if (!identityKeyPairPromise) {
    identityKeyPairPromise = (async () => {
      const existingPair = await idbGet<CryptoKeyPair>(IDENTITY_KEY_ID)
      const alreadyPublished = await idbGet<boolean>(IDENTITY_PUBLISHED_KEY)
      if (existingPair?.privateKey && existingPair?.publicKey && alreadyPublished) return existingPair

      const pair = existingPair?.privateKey && existingPair?.publicKey
        ? existingPair
        : await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey'])
      if (pair !== existingPair) await idbSet(IDENTITY_KEY_ID, pair)

      const publicKeyJwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
      const deviceId = await getMyDeviceId()
      const { error } = await supabase.rpc('upsert_my_e2e_public_key', { p_public_key_jwk: publicKeyJwk, p_device_id: deviceId })
      if (error) throw error
      await idbSet(IDENTITY_PUBLISHED_KEY, true)
      return pair
    })()
  }
  return identityKeyPairPromise
}

// Every currently-registered device for one account, not just one key --
// a recipient can have more than one device, and a message's content key
// needs wrapping once per device so every one of them can read it.
//
// Deliberately uncached: a recipient can register a new device (e.g.
// opening the app on a second phone, or a stuck device finally
// re-publishing) at any point during a sender's session. Caching this
// per account for the session's lifetime -- as an earlier version did
// -- meant a sender whose tab/app had been open since before that
// happened would keep wrapping every message for only the devices it
// saw the first time, permanently excluding the new one until the
// sender's own session restarted. Confirmed live: a session that had
// cached a recipient's single pre-fix device kept producing
// undecryptable messages for that recipient's new device long after it
// had successfully registered. This runs once per outgoing message, not
// a hot path, so there's no real cost to just asking every time.
export async function getDeviceKeysFor(
  supabase: SupabaseClient, portalUserId: string | null, adminUserId: string | null,
): Promise<RecipientKeyInfo[]> {
  const query = supabase.from('chat_e2e_public_keys').select('device_id, public_key_jwk')
  const { data } = portalUserId
    ? await query.eq('portal_user_id', portalUserId)
    : await query.eq('admin_user_id', adminUserId)
  return ((data ?? []) as { device_id: string; public_key_jwk: JsonWebKey }[]).map((r) => ({
    portalUserId, adminUserId, deviceId: r.device_id, publicKeyJwk: r.public_key_jwk,
  }))
}

async function deriveWrappingKey(myPrivateKey: CryptoKey, theirPublicKeyJwk: JsonWebKey): Promise<CryptoKey> {
  const theirPublicKey = await crypto.subtle.importKey('jwk', theirPublicKeyJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: theirPublicKey }, myPrivateKey,
    { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey'],
  )
}

async function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  return blob.arrayBuffer()
}

// Encrypts a message body (and optional attachment bytes / file name)
// with one fresh content key, then wraps that key for every given
// recipient (the sender should always be included as a recipient of
// their own message, so they can read it back later).
export async function encryptForRecipients(
  myKeyPair: CryptoKeyPair,
  myPublicKeyJwk: JsonWebKey,
  bodyPlaintext: string,
  recipients: RecipientKeyInfo[],
  attachment?: { blob: Blob; fileName: string | null },
): Promise<EncryptedPayload> {
  const contentKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])

  const bodyIvBytes = randomIv()
  const bodyCipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: bodyIvBytes }, contentKey, new TextEncoder().encode(bodyPlaintext))

  let attachmentCiphertextBlob: Blob | null = null
  let attachmentIv: string | null = null
  let fileNameCiphertext: string | null = null
  let fileNameIv: string | null = null

  if (attachment) {
    const attachmentIvBytes = randomIv()
    const fileBuf = await blobToArrayBuffer(attachment.blob)
    const encryptedFile = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: attachmentIvBytes }, contentKey, fileBuf)
    attachmentCiphertextBlob = new Blob([encryptedFile], { type: 'application/octet-stream' })
    attachmentIv = b64encode(attachmentIvBytes.buffer)

    if (attachment.fileName) {
      const nameIvBytes = randomIv()
      const encryptedName = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nameIvBytes }, contentKey, new TextEncoder().encode(attachment.fileName))
      fileNameCiphertext = b64encode(encryptedName)
      fileNameIv = b64encode(nameIvBytes.buffer)
    }
  }

  const recipientKeys: WrappedRecipientKey[] = []
  for (const r of recipients) {
    const wrapIvBytes = randomIv()
    const wrappingKey = await deriveWrappingKey(myKeyPair.privateKey, r.publicKeyJwk)
    const wrapped = await crypto.subtle.wrapKey('raw', contentKey, wrappingKey, { name: 'AES-GCM', iv: wrapIvBytes })
    recipientKeys.push({
      recipient_portal_user_id: r.portalUserId,
      recipient_admin_user_id: r.adminUserId,
      recipient_device_id: r.deviceId,
      wrapped_key: b64encode(wrapped),
      wrap_iv: b64encode(wrapIvBytes.buffer),
      sender_public_key_jwk: myPublicKeyJwk,
    })
  }

  return {
    bodyCiphertext: b64encode(bodyCipher), bodyIv: b64encode(bodyIvBytes.buffer),
    attachmentCiphertextBlob, attachmentIv, fileNameCiphertext, fileNameIv, recipientKeys,
  }
}

async function unwrapContentKey(myPrivateKey: CryptoKey, key: DecryptKeyMaterial): Promise<CryptoKey> {
  const wrappingKey = await deriveWrappingKey(myPrivateKey, key.senderPublicKeyJwk)
  return crypto.subtle.unwrapKey(
    'raw', b64decode(key.wrappedKey), wrappingKey,
    { name: 'AES-GCM', iv: b64decode(key.wrapIv) },
    { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
  )
}

// Returns null (rather than throwing) on any failure -- a message that
// can't be decrypted on this device (no local identity key for this
// account yet, e.g. a fresh install) should render as a placeholder,
// not crash the thread.
export async function decryptBody(myPrivateKey: CryptoKey, bodyCiphertext: string, bodyIv: string, key: DecryptKeyMaterial): Promise<string | null> {
  try {
    const contentKey = await unwrapContentKey(myPrivateKey, key)
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64decode(bodyIv) }, contentKey, b64decode(bodyCiphertext))
    return new TextDecoder().decode(plain)
  } catch (e) {
    const { callDebugLog } = await import('./callDebugLog')
    callDebugLog('decryptBody failed', {
      error: e instanceof Error ? `${e.name}: ${e.message}` : String(e),
      hasWrappedKey: !!key.wrappedKey, hasWrapIv: !!key.wrapIv, hasSenderJwk: !!key.senderPublicKeyJwk,
      senderJwkKty: key.senderPublicKeyJwk?.kty, senderJwkCrv: (key.senderPublicKeyJwk as { crv?: string })?.crv,
      myDeviceId: await getMyDeviceId().catch(() => 'error'),
    })
    return null
  }
}

export async function decryptAttachmentBlob(myPrivateKey: CryptoKey, ciphertextBlob: Blob, attachmentIv: string, key: DecryptKeyMaterial): Promise<Blob | null> {
  try {
    const contentKey = await unwrapContentKey(myPrivateKey, key)
    const cipherBuf = await blobToArrayBuffer(ciphertextBlob)
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64decode(attachmentIv) }, contentKey, cipherBuf)
    return new Blob([plain])
  } catch {
    return null
  }
}

export const UNDECRYPTABLE_PLACEHOLDER = "🔒 This message can't be decrypted on this device"

export interface RawMessageDecryptFields {
  body: string
  encrypted: boolean
  body_iv: string | null
  my_wrapped_key: string | null
  my_wrap_iv: string | null
  sender_public_key_jwk: JsonWebKey | null
}

// Used for both a message's own body and (with the reply_to_* columns
// renamed to these same keys by the caller) the text snippet of
// whatever it's replying to.
export async function decryptMessageBody(myPrivateKey: CryptoKey, row: RawMessageDecryptFields): Promise<string> {
  if (!row.encrypted) return row.body
  if (!row.body_iv || !row.my_wrapped_key || !row.my_wrap_iv || !row.sender_public_key_jwk) return UNDECRYPTABLE_PLACEHOLDER
  const plain = await decryptBody(myPrivateKey, row.body, row.body_iv, { wrappedKey: row.my_wrapped_key, wrapIv: row.my_wrap_iv, senderPublicKeyJwk: row.sender_public_key_jwk })
  return plain ?? UNDECRYPTABLE_PLACEHOLDER
}

export interface AttachmentToEncrypt { blob: Blob; fileName: string | null }
export interface PreparedSend {
  encrypted: boolean
  bodyCiphertext?: string
  bodyIv?: string
  attachmentBlob?: Blob
  attachmentIv?: string | null
  fileNameCiphertext?: string | null
  fileNameIv?: string | null
  recipientKeys?: WrappedRecipientKey[]
}

// Shared by the composer and the forward-message flow: encrypts for
// every CURRENT member of the chat, or falls back to plaintext if this
// chat's kind doesn't support E2EE at all, or if any current member
// hasn't published a public key yet (their client hasn't loaded this
// feature's code even once -- rather than block sending or silently
// exclude them from being able to read it, the message is sent
// unencrypted this one time; it encrypts again automatically as soon as
// everyone's client has caught up). The member list always includes the
// sender themself -- that's exactly what let them open this chat at
// all -- so there's no separate "wrap one for myself too" step needed.
export async function prepareEncryptedSend(
  supabase: SupabaseClient, groupId: string, groupKind: string,
  bodyPlaintext: string, attachment?: AttachmentToEncrypt,
): Promise<PreparedSend> {
  if (groupKind !== 'dm' && groupKind !== 'custom') {
    return { encrypted: false, attachmentBlob: attachment?.blob }
  }
  const { data: members } = await supabase.from('chat_group_members').select('portal_user_id, admin_user_id').eq('group_id', groupId)
  const memberList = (members ?? []) as { portal_user_id: string | null; admin_user_id: string | null }[]

  const recipients: RecipientKeyInfo[] = []
  for (const m of memberList) {
    const deviceKeys = await getDeviceKeysFor(supabase, m.portal_user_id, m.admin_user_id)
    if (!deviceKeys.length) return { encrypted: false, attachmentBlob: attachment?.blob }
    recipients.push(...deviceKeys)
  }

  const myKeyPair = await getIdentityKeyPair(supabase)
  const myPublicKeyJwk = await crypto.subtle.exportKey('jwk', myKeyPair.publicKey)
  const payload = await encryptForRecipients(myKeyPair, myPublicKeyJwk, bodyPlaintext, recipients, attachment)
  return {
    encrypted: true,
    bodyCiphertext: payload.bodyCiphertext, bodyIv: payload.bodyIv,
    attachmentBlob: payload.attachmentCiphertextBlob ?? undefined, attachmentIv: payload.attachmentIv,
    fileNameCiphertext: payload.fileNameCiphertext, fileNameIv: payload.fileNameIv,
    recipientKeys: payload.recipientKeys,
  }
}

// Re-encrypts a body with the SAME content key a message already uses
// (for editing) -- needs a fresh IV since reusing (key, iv) to encrypt a
// different plaintext breaks AES-GCM's security outright.
export async function reencryptBodyWithExistingKey(myPrivateKey: CryptoKey, key: DecryptKeyMaterial, newBodyPlaintext: string): Promise<{ bodyCiphertext: string; bodyIv: string } | null> {
  try {
    const wrappingKey = await deriveWrappingKey(myPrivateKey, key.senderPublicKeyJwk)
    const contentKey = await crypto.subtle.unwrapKey(
      'raw', b64decode(key.wrappedKey), wrappingKey,
      { name: 'AES-GCM', iv: b64decode(key.wrapIv) },
      { name: 'AES-GCM', length: 256 }, false, ['encrypt'],
    )
    const ivBytes = randomIv()
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivBytes }, contentKey, new TextEncoder().encode(newBodyPlaintext))
    return { bodyCiphertext: b64encode(cipher), bodyIv: b64encode(ivBytes.buffer) }
  } catch {
    return null
  }
}
