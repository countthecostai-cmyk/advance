-- Security fix: "group_members_self_join" let any signed-in account add
-- itself to ANY group with ANY role, including 'leader', by calling the
-- database directly with the public key. Self-join is now limited to the
-- plain 'member' role, and only for groups in an organization the person
-- already belongs to. Leader rows are written by the server (service role)
-- when someone creates a group.
drop policy if exists "group_members_self_join" on group_members;
create policy "group_members_self_join" on group_members for insert
  with check (
    user_id = auth.uid()
    and role = 'member'
    and is_org_member((select organization_id from groups where id = group_id))
  );
