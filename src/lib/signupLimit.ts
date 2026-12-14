import { createHmac } from 'crypto'
import type { NextRequest } from 'next/server'
import type { createServiceRoleSupabase } from '@/lib/supabase/server'

// Rate limit for /api/auth/start, which makes a new account with no email or
// password. Without a limit, a script could create unlimited accounts.
//
// Each new account writes an audit_logs row ("auth.account_created") with a
// keyed hash of the caller's IP (never the IP itself). Before making another
// account we count recent rows: per network, and across the whole app.
// The per-network limit is generous because a whole church on one Wi-Fi may
// join from the same invite link at once.
export const PER_IP_PER_HOUR = 30
export const GLOBAL_PER_HOUR = 500
const ACTION = 'auth.account_created'

type Admin = ReturnType<typeof createServiceRoleSupabase>

export function clientIpHash(request: NextRequest): string | null {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = forwarded || request.headers.get('x-real-ip') || request.ip
  if (!ip) return null
  const secret = process.env.SHORTCUT_TOKEN_SECRET || 'advance-signup-limit'
  return createHmac('sha256', `signup-ip:${secret}`).update(ip).digest('hex').slice(0, 32)
}

// Returns a message when this caller should wait, or null when they may sign
// up. Fails open: if the count can't be read, sign-up still works.
export async function signupBlocked(admin: Admin, ipHash: string | null): Promise<string | null> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  try {
    const [global, perIp] = await Promise.all([
      admin
        .from('audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('action', ACTION)
        .gte('created_at', since),
      ipHash
        ? admin
            .from('audit_logs')
            .select('id', { count: 'exact', head: true })
            .eq('action', ACTION)
            .eq('metadata->>ip_hash', ipHash)
            .gte('created_at', since)
        : Promise.resolve({ count: 0, error: null }),
    ])
    if (global.error || perIp.error) {
      console.error('signup limit check failed', global.error?.message || perIp.error?.message)
      return null
    }
    if ((perIp.count ?? 0) >= PER_IP_PER_HOUR || (global.count ?? 0) >= GLOBAL_PER_HOUR) {
      return 'Too many new accounts were made from here in the last hour. Please try again in a little while.'
    }
    return null
  } catch (err) {
    console.error('signup limit check failed', err)
    return null
  }
}

export async function recordSignup(admin: Admin, userId: string, ipHash: string | null): Promise<void> {
  const { error } = await admin.from('audit_logs').insert({
    user_id: userId,
    actor: 'system',
    action: ACTION,
    entity_type: 'user',
    entity_id: userId,
    metadata: ipHash ? { ip_hash: ipHash } : {},
  })
  if (error) console.error('signup record failed', error.message)
}
