import { NextResponse } from 'next/server'
import { jsonError, requireUser } from '@/lib/apiAuth'
import { logAudit } from '@/lib/audit'

// DELETE /api/community/groups/:id/members/:userId — a group's leader (or an
// admin of its organization) removes someone from the group. This is how a
// leader acts on a report about a member (App Store Review Guideline 1.2):
// the removed person stops seeing the group's members and events at once.
//
// Runs as the signed-in user, so the group_members_leader_manage RLS policy
// is what actually allows the delete; the checks here only give clear errors
// and stop a leader from removing another leader.
export async function DELETE(_request: Request, { params }: { params: { id: string; userId: string } }) {
  const auth = await requireUser()
  if ('error' in auth) return auth.error
  const { supabase, user } = auth

  if (params.userId === user.id) return jsonError('To leave this group yourself, use Leave group.', 400)

  const { data: group } = await supabase.from('groups').select('id, organization_id').eq('id', params.id).maybeSingle()
  if (!group) return jsonError('Group not found', 404)

  const [{ data: members, error: readError }, { data: orgRole }] = await Promise.all([
    supabase.from('group_members').select('user_id, role').eq('group_id', params.id),
    supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', group.organization_id)
      .eq('user_id', user.id)
      .maybeSingle(),
  ])
  if (readError) return jsonError(readError.message, 500)

  const me = members?.find((m) => m.user_id === user.id)
  const target = members?.find((m) => m.user_id === params.userId)
  const isAdmin = orgRole?.role === 'admin'
  const isLeader = me?.role === 'leader'

  if (!isAdmin && !isLeader) return jsonError('Only the group leader can remove people', 403)
  if (!target) return NextResponse.json({ ok: true }) // already gone
  if (target.role === 'leader' && !isAdmin) return jsonError('Only an admin can remove a leader', 403)

  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', params.id)
    .eq('user_id', params.userId)
  if (error) return jsonError(error.message, 500)

  await logAudit(supabase, {
    userId: user.id,
    actor: 'user',
    action: 'community.group.member_removed',
    entityType: 'group',
    entityId: params.id,
    metadata: { removed_user_id: params.userId },
  })

  return NextResponse.json({ ok: true })
}
