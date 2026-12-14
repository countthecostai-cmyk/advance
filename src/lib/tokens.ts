import { createHmac, randomBytes, timingSafeEqual, createHash } from 'crypto'

// Server-only module (uses Node's `crypto`). Never import this from a
// 'use client' file.

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

function base64urlJson(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj)).toString('base64url')
}

function parseBase64urlJson<T>(value: string): T | null {
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as T
  } catch {
    return null
  }
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

// -----------------------------------------------------------------------
// Shortcut session tokens
//
// Format: <base64url(payload json)>.<base64url(hmac)>
// The token itself is never stored — only sha256(token) lives in
// shortcut_sessions.token_hash, so a database leak alone can't be used to
// impersonate a running Shortcut session.
// -----------------------------------------------------------------------

export interface ShortcutTokenPayload {
  uid: string // user id
  cid: string // campaign id
  sid: string // random session id, ties the token to one shortcut_sessions row
  exp: number // unix seconds
}

export function createShortcutToken(payload: Omit<ShortcutTokenPayload, 'sid'>): {
  token: string
  tokenHash: string
  sid: string
} {
  const secret = requireEnv('SHORTCUT_TOKEN_SECRET')
  const sid = randomBytes(16).toString('hex')
  const full: ShortcutTokenPayload = { ...payload, sid }
  const encoded = base64urlJson(full)
  const signature = sign(encoded, secret)
  const token = `${encoded}.${signature}`
  const tokenHash = createHash('sha256').update(token).digest('hex')
  return { token, tokenHash, sid }
}

export function verifyShortcutToken(token: string): ShortcutTokenPayload | null {
  const secret = requireEnv('SHORTCUT_TOKEN_SECRET')
  const parts = token.split('.')
  const [encoded, signature] = parts
  if (parts.length !== 2 || !encoded || !signature) return null
  const expected = sign(encoded, secret)
  if (!safeEqual(signature, expected)) return null

  const payload = parseBase64urlJson<ShortcutTokenPayload>(encoded)
  if (!payload || typeof payload.exp !== 'number') return null
  if (payload.exp < Math.floor(Date.now() / 1000)) return null
  return payload
}

export function hashShortcutToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

// -----------------------------------------------------------------------
// Public opt-out link tokens
//
// Embedded in every outgoing message's footer. Deliberately stateless and
// non-expiring (a recipient might tap it weeks after the text arrived) and
// keyed by phone number rather than contact id, so it keeps working even if
// the contact record is later edited, merged, or deleted.
// -----------------------------------------------------------------------

export interface OptOutTokenPayload {
  uid: string // the sending account's user id
  phone: string // E.164
}

export function createOptOutToken(payload: OptOutTokenPayload): string {
  const secret = requireEnv('OPT_OUT_TOKEN_SECRET')
  const encoded = base64urlJson(payload)
  const signature = sign(encoded, secret)
  return `${encoded}.${signature}`
}

export function verifyOptOutToken(token: string): OptOutTokenPayload | null {
  const secret = requireEnv('OPT_OUT_TOKEN_SECRET')
  const parts = token.split('.')
  const [encoded, signature] = parts
  if (parts.length !== 2 || !encoded || !signature) return null
  const expected = sign(encoded, secret)
  if (!safeEqual(signature, expected)) return null
  return parseBase64urlJson<OptOutTokenPayload>(encoded)
}

// -----------------------------------------------------------------------
// Contacts-import Shortcut tokens
//
// A personal, long-lived link embedded once into the "Add to Advance"
// Shortcut a person builds on their iPhone (see /docs/import-contacts).
// Unlike the per-send shortcut session tokens above, this isn't tied to a
// campaign or an expiry — it behaves like an API key: opaque random bytes,
// never stored in cleartext (only sha256(token) lives in
// profiles.contacts_import_token_hash), and regenerating it from Settings
// immediately invalidates the old one.
// -----------------------------------------------------------------------

export function createContactsImportToken(): { token: string; tokenHash: string } {
  const token = randomBytes(24).toString('base64url')
  const tokenHash = createHash('sha256').update(token).digest('hex')
  return { token, tokenHash }
}

export function hashContactsImportToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

// -----------------------------------------------------------------------
// Group invite links
//
// A leader shares /join/<token>; anyone who opens it can join that
// organization (and group) as a regular member. Signed with the shortcut
// secret but under an "invite:" prefix, so an invite signature can never be
// replayed as any other kind of token (and vice versa).
//
// Links expire INVITE_TTL_DAYS after they're made, so a link that leaks or
// sits in an old group chat stops letting strangers in. Links made before
// expiry existed carry no `exp`; they keep working until LEGACY_INVITE_CUTOFF
// so leaders have time to share a fresh one.
// -----------------------------------------------------------------------

export const INVITE_TTL_DAYS = 30
const LEGACY_INVITE_CUTOFF = Date.UTC(2027, 0, 15) / 1000 // Jan 15, 2027

export interface InviteTokenPayload {
  o: string // organization id
  g?: string // group id (optional: org-wide invite when absent)
  exp?: number // unix seconds; absent only on links made before expiry existed
}

export function createInviteToken(payload: Omit<InviteTokenPayload, 'exp'>): string {
  const secret = requireEnv('SHORTCUT_TOKEN_SECRET')
  const exp = Math.floor(Date.now() / 1000) + INVITE_TTL_DAYS * 24 * 60 * 60
  const encoded = base64urlJson({ ...payload, exp })
  return `${encoded}.${sign(`invite:${encoded}`, secret)}`
}

export type InviteCheck =
  | { ok: true; invite: InviteTokenPayload }
  | { ok: false; reason: 'invalid' | 'expired' }

export function checkInviteToken(token: string): InviteCheck {
  const secret = requireEnv('SHORTCUT_TOKEN_SECRET')
  const parts = token.split('.')
  const [encoded, signature] = parts
  if (parts.length !== 2 || !encoded || !signature) return { ok: false, reason: 'invalid' }
  if (!safeEqual(signature, sign(`invite:${encoded}`, secret))) return { ok: false, reason: 'invalid' }
  const payload = parseBase64urlJson<InviteTokenPayload>(encoded)
  if (!payload || typeof payload.o !== 'string') return { ok: false, reason: 'invalid' }
  const expiresAt = typeof payload.exp === 'number' ? payload.exp : LEGACY_INVITE_CUTOFF
  if (expiresAt < Math.floor(Date.now() / 1000)) return { ok: false, reason: 'expired' }
  return { ok: true, invite: payload }
}

export function verifyInviteToken(token: string): InviteTokenPayload | null {
  const result = checkInviteToken(token)
  return result.ok ? result.invite : null
}

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not configured on the server`)
  return value
}
