-- SplitIt Row Level Security (RLS) Policies
-- Enabled on core account/group tables as a database-level defense layer.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_group_member(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select p_user_id = (select auth.uid())
    and exists (
      select 1
      from public.group_members gm
      where gm.group_id = p_group_id
        and gm.user_id = p_user_id
        and gm.deleted_at is null
    );
$$;

create or replace function private.is_group_admin(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select p_user_id = (select auth.uid())
    and exists (
      select 1
      from public.group_members gm
      where gm.group_id = p_group_id
        and gm.user_id = p_user_id
        and gm.role = 'admin'
        and gm.deleted_at is null
    );
$$;

revoke all on function private.is_group_member(uuid, uuid) from public, anon;
revoke all on function private.is_group_admin(uuid, uuid) from public, anon;
grant execute on function private.is_group_member(uuid, uuid) to authenticated;
grant execute on function private.is_group_admin(uuid, uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.invites enable row level security;

-- profiles: users can read co-members and update only their own profile
create policy profiles_select_self_or_shared on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1 from public.group_members gm1
    join public.group_members gm2 on gm1.group_id = gm2.group_id
    where gm1.user_id = (select auth.uid())
      and gm2.user_id = profiles.id
      and gm1.deleted_at is null
      and gm2.deleted_at is null
  )
);

create policy profiles_insert_self on public.profiles
for insert to authenticated
with check (id = (select auth.uid()));

create policy profiles_update_self on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- groups: visible to active members; created by authenticated user; updated by admins
create policy groups_select_member on public.groups
for select to authenticated
using (deleted_at is null and private.is_group_member(id, (select auth.uid())));

create policy groups_insert_creator on public.groups
for insert to authenticated
with check (created_by = (select auth.uid()));

create policy groups_update_admin on public.groups
for update to authenticated
using (private.is_group_admin(id, (select auth.uid())))
with check (private.is_group_admin(id, (select auth.uid())));

-- group_members
create policy group_members_select_member on public.group_members
for select to authenticated
using (private.is_group_member(group_id, (select auth.uid())));

create policy group_members_insert_admin on public.group_members
for insert to authenticated
with check (private.is_group_admin(group_id, (select auth.uid())));

create policy group_members_update_admin on public.group_members
for update to authenticated
using (private.is_group_admin(group_id, (select auth.uid())))
with check (private.is_group_admin(group_id, (select auth.uid())));

-- invites
create policy invites_select_member on public.invites
for select to authenticated
using (private.is_group_member(group_id, (select auth.uid())));

create policy invites_insert_admin on public.invites
for insert to authenticated
with check (private.is_group_admin(group_id, (select auth.uid())));

create policy invites_update_admin on public.invites
for update to authenticated
using (private.is_group_admin(group_id, (select auth.uid())))
with check (private.is_group_admin(group_id, (select auth.uid())));

create policy invites_delete_admin on public.invites
for delete to authenticated
using (private.is_group_admin(group_id, (select auth.uid())));
