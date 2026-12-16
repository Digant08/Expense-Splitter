-- Verified-user profile sync trigger + 5 MB avatars Storage bucket + active group/invite indexes

create or replace function private.handle_verified_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
  v_avatar_url text;
begin
  -- Account profile exists in SplitIt only after email confirmation (or verified OAuth)
  if new.email_confirmed_at is null or new.email is null then
    return new;
  end if;

  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(new.email, '@', 1)
  );

  v_avatar_url := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
  );

  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, lower(new.email), v_full_name, v_avatar_url)
  on conflict (id) do update
  set
    email = lower(excluded.email),
    full_name = coalesce(nullif(trim(public.profiles.full_name), ''), excluded.full_name),
    avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
    updated_at = now();

  return new;
end;
$$;

revoke all on function private.handle_verified_user() from public, anon, authenticated;

create or replace trigger on_auth_user_verified
after insert or update of email_confirmed_at, raw_user_meta_data
on auth.users
for each row execute function private.handle_verified_user();

-- Avatars bucket: max 5 MB images (JPEG, PNG, WebP), public CDN URLs without bucket listing
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_owner_select on storage.objects
for select to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
);

create policy avatars_owner_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
);

create policy avatars_owner_update on storage.objects
for update to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
);

create policy avatars_owner_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
);

-- Partial performance indexes for active group memberships and invites
create index if not exists idx_group_members_active_user
  on public.group_members (user_id, group_id)
  where deleted_at is null;

create index if not exists idx_group_members_active_group
  on public.group_members (group_id, role)
  where deleted_at is null;

create index if not exists idx_invites_active_code
  on public.invites (code)
  where deleted_at is null and revoked_at is null;

create index if not exists idx_invites_active_group
  on public.invites (group_id, expires_at desc)
  where deleted_at is null;
