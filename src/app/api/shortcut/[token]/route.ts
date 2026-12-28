import { NextResponse } from 'next/server'
import { requireShortcutSession } from '@/lib/shortcutAuth'
import { logAudit } from '@/lib/audit'
import { recipientsPerRun } from '@/lib/constants'

// GET /api/shortcut/:token — the Shortcut's very first action ("Get
// Contents of URL"). Returns the recipients for this run: the whole list when
// the campaign is set to send to everyone in one tap (the default), or a
// smaller batch if the sender chose batches (see docs/APPLE_SHORTCUTS.md) as plain JSON the Shortcut loops over with "Repeat with Each."
//
// Every recipient returned here is atomically flipped from 'pending' to
// 'claimed' so a second concurrent fetch (e.g. the user double-tapping
// Send) can't hand out the same recipient twice.

// Harmless endpoint the sender can call when nothing is due.
export async function POST(_request: Request, { params }: { params: { token: string } }) {
  if (params.token === 'idle') return NextResponse.json({ ok: true })
  return NextResponse.json({ error: 'Not found' }, { status: 404 })
}

export async function GET(request: Request, { params }: { params: { token: string } }) {
  // The scheduled-send automation passes the token "idle" when nothing is due.
  // The sender still calls progress/complete URLs at the end, so give it
  // harmless ones (otherwise it stops with "No URL Specified").
  if (params.token === 'idle') {
    const origin = new URL(request.url).origin
    const idleUrl = `${origin}/api/shortcut/idle`
    return NextResponse.json({
      continue: false,
      done: true,
      recipients: [],
      message: 'Nothing scheduled right now.',
      progress_url: idleUrl,
      complete_url: idleUrl,
    })
  }
  const auth = await requireShortcutSession(params.token)
  if ('error' in auth) return auth.error
  const { supabase, session, campaign } = auth

  if (!['queued', 'sending'].includes(campaign.status)) {
    return NextResponse.json({ continue: false, reason: `Advance is ${campaign.status}.`, recipients: [] })
  }

  const { data: pending, error } = await supabase
    .from('campaign_recipients')
    .select('id, contact_id, phone_number, first_name, last_name, personalized_message, sequence_index')
    .eq('campaign_id', campaign.id)
    .eq('status', 'pending')
    .order('sequence_index')
    .limit(recipientsPerRun(campaign.chunk_size))

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (!pending || pending.length === 0) {
    return NextResponse.json({
      continue: false,
      done: true,
      recipients: [],
      message: 'No recipients left to send.',
    })
  }

  // Someone may have opted out after this was written (a scheduled text can wait
  // days). Check again right before sending and skip them.
  if (!campaign.is_test_mode) {
    const phones = pending.map((p) => p.phone_number)
    const contactIds = pending.map((p) => p.contact_id).filter(Boolean) as string[]
    const [{ data: sup }, { data: out }] = await Promise.all([
      supabase.from('suppression_list').select('phone_number').eq('user_id', campaign.user_id).in('phone_number', phones),
      contactIds.length
        ? supabase.from('contacts').select('id').eq('user_id', campaign.user_id).eq('opted_out', true).in('id', contactIds)
        : Promise.resolve({ data: [] as { id: string }[] }),
    ])
    const supPhones = new Set((sup ?? []).map((r) => r.phone_number))
    const outIds = new Set((out ?? []).map((r) => r.id))
    const skip = pending.filter((p) => supPhones.has(p.phone_number) || (p.contact_id && outIds.has(p.contact_id))).map((p) => p.id)
    if (skip.length) {
      await supabase.from('campaign_recipients').update({ status: 'skipped_suppressed' }).in('id', skip).eq('status', 'pending')
      const skipSet = new Set(skip)
      for (let i = pending.length - 1; i >= 0; i--) if (skipSet.has(pending[i]!.id)) pending.splice(i, 1)
    }
  }
  if (pending.length === 0) {
    return NextResponse.json({ continue: false, done: true, recipients: [], message: 'No recipients left to send.' })
  }

  // Claim only rows that are still 'pending' at the moment of the update, and
  // hand out only the rows this call actually claimed. Without the status
  // guard, two overlapping fetches (a double tap, or a scheduled run racing a
  // manual one) could both read the same pending rows and send the same text
  // twice.
  const ids = pending.map((p) => p.id)
  const { data: claimedRows, error: claimError } = await supabase
    .from('campaign_recipients')
    .update({ status: 'claimed', claimed_at: new Date().toISOString() })
    .in('id', ids)
    .eq('status', 'pending')
    .select('id')
  if (claimError) return NextResponse.json({ error: claimError.message }, { status: 500 })
  const claimedIds = new Set((claimedRows ?? []).map((r) => r.id))
  const batch = pending.filter((p) => claimedIds.has(p.id))
  if (batch.length === 0) {
    return NextResponse.json({
      continue: false,
      recipients: [],
      message: 'Another send already picked up these recipients.',
    })
  }

  if (campaign.status === 'queued') {
    await supabase.from('campaigns').update({ status: 'sending' }).eq('id', campaign.id)
  }

  await supabase.from('shortcut_sessions').update({ last_used_at: new Date().toISOString() }).eq('id', session.id)

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')

  await logAudit(supabase, {
    userId: campaign.user_id,
    actor: 'shortcut',
    action: 'shortcut.fetched_chunk',
    entityType: 'campaign',
    entityId: campaign.id,
    metadata: { count: batch.length },
  })

  return NextResponse.json({
    continue: true,
    campaign_id: campaign.id,
    campaign_name: campaign.name,
    rate_limit_seconds: campaign.rate_limit_seconds,
    progress_url: `${appUrl}/api/shortcut/${params.token}/progress`,
    complete_url: `${appUrl}/api/shortcut/${params.token}/complete`,
    recipients: batch.map((p) => ({
      recipient_id: p.id,
      phone_number: p.phone_number,
      message: p.personalized_message,
      first_name: p.first_name,
    })),
  })
}
