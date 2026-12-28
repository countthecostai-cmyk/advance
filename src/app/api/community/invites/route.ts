import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { jsonError } from '@/lib/apiAuth'
import { requireOrgContext } from '@/lib/community/requireOrg'
import { createInviteToken } from '@/lib/tokens'

const bodySchema = z.object({ group_id: z.string().uuid().optional() })

// POST /api/community/invites — returns a shareable invite link. Group
// invites: the group's leader or an org admin. Org-wide invites: admins.
export async function POST(request: NextRequest) {
  const auth = await requireOrgContext()
  if ('error' in auth) return auth.error
  const { supabase, user, orgId, role } = auth

  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})))
  if (!parsed.success) return jsonError('Invalid input')
  const groupId = parsed.data.group_id

  if (groupId) {
    const { data: group } = await supabase.from('groups').select('id, organization_id').eq('id', groupId).maybeSingle()
    if (!group) return jsonError('Group not found', 404)
    // Someone can belong to more than one organization; judge by the group's own.
    const { data: membership } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', group.organization_id)
      .eq('user_id', user.id)
      .maybeSingle()
    if (!membership) return jsonError('Group not found', 404)
    if (membership.role !== 'admin') {
      const { data: leader } = await supabase
        .from('group_members')
        .select('role')
        .eq('group_id', groupId)
        .eq('user_id', user.id)
        .maybeSingle()
      if (leader?.role !== 'leader') return jsonError('Only the group leader can invite people', 403)
    }
  } else if (role !== 'admin') {
    return jsonError('Only an admin can invite people to the whole organization', 403)
  }

  let inviteOrg = orgId
  if (groupId) {
    const { data: g } = await supabase.from('groups').select('organization_id').eq('id', groupId).maybeSingle()
    if (g?.organization_id) inviteOrg = g.organization_id
  }
  const token = createInviteToken(groupId ? { o: inviteOrg, g: groupId } : { o: orgId })
  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
  return NextResponse.json({ url: `${origin.replace(/\/$/, '')}/join/${token}` })
}
