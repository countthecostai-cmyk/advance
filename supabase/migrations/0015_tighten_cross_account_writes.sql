-- Security fix: several "own row" insert/update policies checked only that
-- user_id is the caller, not that the row they point at is theirs too.
-- Each fix below adds that second check. The app's own routes already only
-- write rows that pass these checks, so nothing the app does changes.

-- 1. Recipients can only be added to your own advance. Before, an account
--    that knew another account's advance id could add a recipient (any number,
--    any message) to it, and that person's phone would text it.
drop policy if exists "cr_insert_own" on campaign_recipients;
create policy "cr_insert_own" on campaign_recipients for insert
  with check (user_id = auth.uid() and exists (select 1 from campaigns c where c.id = campaign_id and c.user_id = auth.uid()));
drop policy if exists "cr_update_own" on campaign_recipients;
create policy "cr_update_own" on campaign_recipients for update using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from campaigns c where c.id = campaign_id and c.user_id = auth.uid()));

-- 2. Same for send sessions and message history.
drop policy if exists "shortcut_sessions_insert_own" on shortcut_sessions;
create policy "shortcut_sessions_insert_own" on shortcut_sessions for insert
  with check (user_id = auth.uid() and exists (select 1 from campaigns c where c.id = campaign_id and c.user_id = auth.uid()));
drop policy if exists "shortcut_sessions_update_own" on shortcut_sessions;
create policy "shortcut_sessions_update_own" on shortcut_sessions for update using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from campaigns c where c.id = campaign_id and c.user_id = auth.uid()));
drop policy if exists "messages_insert_own" on messages;
create policy "messages_insert_own" on messages for insert
  with check (user_id = auth.uid() and (campaign_id is null or exists (select 1 from campaigns c where c.id = campaign_id and c.user_id = auth.uid())));

-- 3. RSVPs only for events in a group you belong to (or your org's events).
drop policy if exists "rsvps_self_insert" on rsvps;
create policy "rsvps_self_insert" on rsvps for insert with check (
  user_id = auth.uid() and exists (select 1 from events e where e.id = event_id
    and ((e.group_id is null and is_org_member(e.organization_id)) or is_group_member(e.group_id))));
drop policy if exists "rsvps_self_update" on rsvps;
create policy "rsvps_self_update" on rsvps for update using (user_id = auth.uid()) with check (
  user_id = auth.uid() and exists (select 1 from events e where e.id = event_id
    and ((e.group_id is null and is_org_member(e.organization_id)) or is_group_member(e.group_id))));

-- 4. A group leader can edit their group but not move it into another organization.
drop policy if exists "groups_leader_update" on groups;
create policy "groups_leader_update" on groups for update using (is_group_leader(id))
  with check (is_group_leader(id) and organization_id = (select g.organization_id from groups g where g.id = groups.id));
