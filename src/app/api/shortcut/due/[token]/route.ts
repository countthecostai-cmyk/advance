import { NextResponse } from 'next/server'
import { createServiceRoleSupabase } from '@/lib/supabase/server'
import { verifyScheduleToken } from '@/lib/scheduleToken'
import { issueShortcutSession } from '@/lib/shortcutSession'
import { checkDailySendCap } from '@/lib/rateLimit'
import { logAudit } from '@/lib/audit'
import type { Profile } from '@/lib/types/database.types'

// GET /api/shortcut/due/:token — called by the iPhone's timed automation.
// If one of this person's scheduled advances is due, it is started and a normal
// one-run Shortcut session token comes back ({ due: true, token }), which the
// automation hands to the regular "Advance Sender" Shortcut. Always HTTP 200 so
// the automation never shows an error.
// When nothing is due the answer still carries token "idle", which the sender
// Shortcut treats as "nothing to send" (see /api/shortcut/idle), so the phone
// automation never has to branch and never shows an error.
function idle(reason?: string) {
  return { due: false, token: 'idle', ...(reason ? { reason } : {}) }
}

export async function GET(_request: Request, { params }: { params: { token: string } }) {
  const parsed = verifyScheduleToken(params.token)
  if (!parsed) return NextResponse.json(idle('invalid link'))

  const admin = createServiceRoleSupabase()
  const { data: profile } = await admin.from('profiles').select('*').eq('id', parsed.userId).maybeSingle()
  const p = profile as (Profile & { schedule_nonce?: string | null }) | null
  if (!p || !p.schedule_nonce || p.schedule_nonce !== parsed.nonce) {
    return NextResponse.json(idle('link was reset'))
  }

  await admin.from('profiles').update({ schedule_last_checked_at: new Date().toISOString() } as never).eq('id', p.id)

  // Keep the last few check-in times so the app can learn when this phone really
  // checks and show honest send times. Best effort; never blocks the check.
  try {
    const { data: u } = await admin.auth.admin.getUserById(p.id)
    const prev = ((u?.user?.app_metadata as { schedule_checks?: string[] } | undefined)?.schedule_checks ?? []).slice(-39)
    await admin.auth.admin.updateUserById(p.id, {
      app_metadata: { ...(u?.user?.app_metadata ?? {}), schedule_checks: [...prev, new Date().toISOString()] },
    })
  } catch {
    /* ignore */
  }

  const { data: due } = await admin
    .from('campaigns')
    .select('*')
    .eq('user_id', p.id)
    .eq('status', 'ready')
    .not('scheduled_at', 'is', null)
    .lte('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(1)
  const campaign = due?.[0]
  if (!campaign) return NextResponse.json(idle())

  if (!campaign.is_test_mode) {
    const cap = await checkDailySendCap(admin, p, campaign.recipient_count)
    if (!cap.allowed) return NextResponse.json(idle(cap.reason))
  }

  // Claim it first (ready -> queued) so two overlapping checks can't both start it.
  const { data: claimed } = await admin
    .from('campaigns')
    .update({ status: 'queued', started_at: new Date().toISOString() })
    .eq('id', campaign.id)
    .eq('status', 'ready')
    .select('id')
  if (!claimed || claimed.length === 0) return NextResponse.json(idle())

  const session = await issueShortcutSession(admin, p.id, campaign.id)
  await logAudit(admin, {
    userId: p.id,
    actor: 'shortcut',
    action: 'campaign.started_scheduled',
    entityType: 'campaign',
    entityId: campaign.id,
    metadata: { recipient_count: campaign.recipient_count, scheduled_at: campaign.scheduled_at },
  })

  return NextResponse.json({ due: true, token: session.token, campaign_name: campaign.name, recipients: campaign.recipient_count })
}
