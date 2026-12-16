-- SplitIt Initial PostgreSQL / Supabase Migration
-- Core tables for accounts, groups, memberships, and invite codes.

create extension if not exists "pgcrypto";

-- Automatic updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. profiles (mirrors auth.users id)
create table public.profiles (
  id uuid primary key,
  email text not null unique,
  full_name text not null,
  upi_id text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- 2. groups
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  group_type text not null check (group_type in ('room', 'trip', 'mess', 'club', 'other')),
  simplify_debts boolean not null default true,
  archived_at timestamptz,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index idx_groups_created_by on public.groups (created_by);
create trigger trg_groups_updated_at
before update on public.groups
for each row execute function public.set_updated_at();

-- 3. group_members
create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (group_id, user_id)
);

create index idx_group_members_group_id on public.group_members (group_id);
create index idx_group_members_user_id on public.group_members (user_id);
create trigger trg_group_members_updated_at
before update on public.group_members
for each row execute function public.set_updated_at();

-- 4. invites
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  code text not null unique,
  created_by uuid not null references public.profiles(id) on delete restrict,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index idx_invites_group_id on public.invites (group_id);
create index idx_invites_created_by on public.invites (created_by);
create trigger trg_invites_updated_at
before update on public.invites
for each row execute function public.set_updated_at();
