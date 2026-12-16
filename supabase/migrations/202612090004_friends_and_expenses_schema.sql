-- Friendships, expenses, payers, splits, comments, integrity trigger, and RLS policies

-- 5. friendships
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);

create index idx_friendships_requester_id on public.friendships (requester_id);
create index idx_friendships_addressee_id on public.friendships (addressee_id);
create trigger trg_friendships_updated_at
before update on public.friendships
for each row execute function public.set_updated_at();

-- 6. expenses
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  description text not null check (length(trim(description)) > 0),
  category text not null,
  split_type text not null check (split_type in ('equal', 'exact', 'percentage', 'shares')),
  amount_paise bigint not null check (amount_paise > 0),
  occurred_at timestamptz not null,
  notes text not null default '',
  receipt_path text,
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index idx_expenses_group_date on public.expenses (group_id, occurred_at desc);
create index idx_expenses_created_by on public.expenses (created_by);
create trigger trg_expenses_updated_at
before update on public.expenses
for each row execute function public.set_updated_at();

-- 7. expense_payers
create table public.expense_payers (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete restrict,
  amount_paise bigint not null check (amount_paise > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (expense_id, user_id)
);

create index idx_expense_payers_expense_id on public.expense_payers (expense_id);
create index idx_expense_payers_user_id on public.expense_payers (user_id);
create trigger trg_expense_payers_updated_at
before update on public.expense_payers
for each row execute function public.set_updated_at();

-- 8. expense_splits
create table public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete restrict,
  amount_paise bigint not null check (amount_paise > 0),
  percentage_bp integer check (percentage_bp is null or percentage_bp > 0),
  shares integer check (shares is null or shares > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (expense_id, user_id)
);

create index idx_expense_splits_expense_id on public.expense_splits (expense_id);
create index idx_expense_splits_user_id on public.expense_splits (user_id);
create trigger trg_expense_splits_updated_at
before update on public.expense_splits
for each row execute function public.set_updated_at();

-- 9. comments
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index idx_comments_expense_id on public.comments (expense_id);
create index idx_comments_author_id on public.comments (author_id);
create trigger trg_comments_updated_at
before update on public.comments
for each row execute function public.set_updated_at();

-- Transactional deferred integrity check:
-- Ensures sum(payers) == expense.amount_paise, sum(splits) == expense.amount_paise,
-- and all participants belong to the group when group_id is set.
create or replace function public.verify_expense_integrity()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_expense_id uuid;
  v_expense record;
  v_payers_sum bigint;
  v_splits_sum bigint;
begin
  if tg_table_name = 'expenses' then
    v_expense_id := coalesce(new.id, old.id);
  else
    v_expense_id := coalesce(new.expense_id, old.expense_id);
  end if;

  select id, group_id, created_by, amount_paise, deleted_at
  into v_expense
  from public.expenses
  where id = v_expense_id;

  if not found or v_expense.deleted_at is not null then
    return null;
  end if;

  select coalesce(sum(amount_paise), 0)
  into v_payers_sum
  from public.expense_payers
  where expense_id = v_expense_id and deleted_at is null;

  select coalesce(sum(amount_paise), 0)
  into v_splits_sum
  from public.expense_splits
  where expense_id = v_expense_id and deleted_at is null;

  if v_payers_sum <> v_expense.amount_paise then
    raise exception 'Expense % payer sum (%) must equal expense total (%)',
      v_expense_id, v_payers_sum, v_expense.amount_paise;
  end if;

  if v_splits_sum <> v_expense.amount_paise then
    raise exception 'Expense % split sum (%) must equal expense total (%)',
      v_expense_id, v_splits_sum, v_expense.amount_paise;
  end if;

  if v_expense.group_id is not null then
    if not exists (
      select 1 from public.group_members gm
      where gm.group_id = v_expense.group_id
        and gm.user_id = v_expense.created_by
        and gm.deleted_at is null
    ) then
      raise exception 'Expense actor % is not an active member of group %',
        v_expense.created_by, v_expense.group_id;
    end if;

    if exists (
      select 1 from public.expense_payers ep
      where ep.expense_id = v_expense_id
        and ep.deleted_at is null
        and not exists (
          select 1 from public.group_members gm
          where gm.group_id = v_expense.group_id
            and gm.user_id = ep.user_id
            and gm.deleted_at is null
        )
    ) then
      raise exception 'All expense payers must be active members of group %',
        v_expense.group_id;
    end if;

    if exists (
      select 1 from public.expense_splits es
      where es.expense_id = v_expense_id
        and es.deleted_at is null
        and not exists (
          select 1 from public.group_members gm
          where gm.group_id = v_expense.group_id
            and gm.user_id = es.user_id
            and gm.deleted_at is null
        )
    ) then
      raise exception 'All expense splits must belong to active members of group %',
        v_expense.group_id;
    end if;
  end if;

  return null;
end;
$$;

create constraint trigger trg_verify_expense_on_expenses
after insert or update on public.expenses
deferrable initially deferred
for each row execute function public.verify_expense_integrity();

create constraint trigger trg_verify_expense_on_payers
after insert or update or delete on public.expense_payers
deferrable initially deferred
for each row execute function public.verify_expense_integrity();

create constraint trigger trg_verify_expense_on_splits
after insert or update or delete on public.expense_splits
deferrable initially deferred
for each row execute function public.verify_expense_integrity();

-- Row Level Security policies
alter table public.friendships enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_payers enable row level security;
alter table public.expense_splits enable row level security;
alter table public.comments enable row level security;

-- Allow co-friends to view each other's profiles
drop policy if exists profiles_select_self_or_shared on public.profiles;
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
  or exists (
    select 1 from public.friendships f
    where f.deleted_at is null
      and (
        (f.requester_id = (select auth.uid()) and f.addressee_id = profiles.id)
        or (f.addressee_id = (select auth.uid()) and f.requester_id = profiles.id)
      )
  )
);

-- friendships
create policy friendships_select_party on public.friendships
for select to authenticated
using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

create policy friendships_insert_requester on public.friendships
for insert to authenticated
with check (requester_id = (select auth.uid()));

create policy friendships_update_party on public.friendships
for update to authenticated
using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()))
with check (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

-- expenses (group members or 1:1 creator/participant)
create policy expenses_select_participant on public.expenses
for select to authenticated
using (
  (group_id is not null and private.is_group_member(group_id, (select auth.uid())))
  or (
    group_id is null
    and (
      created_by = (select auth.uid())
      or exists (
        select 1 from public.expense_payers ep
        where ep.expense_id = expenses.id
          and ep.user_id = (select auth.uid())
          and ep.deleted_at is null
      )
      or exists (
        select 1 from public.expense_splits es
        where es.expense_id = expenses.id
          and es.user_id = (select auth.uid())
          and es.deleted_at is null
      )
    )
  )
);

create policy expenses_insert_member on public.expenses
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (group_id is null or private.is_group_member(group_id, (select auth.uid())))
);

create policy expenses_update_member on public.expenses
for update to authenticated
using (
  created_by = (select auth.uid())
  or (group_id is not null and private.is_group_member(group_id, (select auth.uid())))
)
with check (
  group_id is null or private.is_group_member(group_id, (select auth.uid()))
);

-- expense_payers & expense_splits inherit expense visibility
create policy expense_payers_member on public.expense_payers
for all to authenticated
using (
  exists (
    select 1 from public.expenses e
    where e.id = expense_payers.expense_id
      and (
        (e.group_id is not null and private.is_group_member(e.group_id, (select auth.uid())))
        or e.created_by = (select auth.uid())
        or expense_payers.user_id = (select auth.uid())
      )
  )
)
with check (
  exists (
    select 1 from public.expenses e
    where e.id = expense_payers.expense_id
      and (
        (e.group_id is not null and private.is_group_member(e.group_id, (select auth.uid())))
        or e.created_by = (select auth.uid())
      )
  )
);

create policy expense_splits_member on public.expense_splits
for all to authenticated
using (
  exists (
    select 1 from public.expenses e
    where e.id = expense_splits.expense_id
      and (
        (e.group_id is not null and private.is_group_member(e.group_id, (select auth.uid())))
        or e.created_by = (select auth.uid())
        or expense_splits.user_id = (select auth.uid())
      )
  )
)
with check (
  exists (
    select 1 from public.expenses e
    where e.id = expense_splits.expense_id
      and (
        (e.group_id is not null and private.is_group_member(e.group_id, (select auth.uid())))
        or e.created_by = (select auth.uid())
      )
  )
);

-- comments
create policy comments_select_member on public.comments
for select to authenticated
using (
  exists (
    select 1 from public.expenses e
    where e.id = comments.expense_id
      and (
        (e.group_id is not null and private.is_group_member(e.group_id, (select auth.uid())))
        or e.created_by = (select auth.uid())
      )
  )
);

create policy comments_insert_member on public.comments
for insert to authenticated
with check (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.expenses e
    where e.id = comments.expense_id
      and (
        (e.group_id is not null and private.is_group_member(e.group_id, (select auth.uid())))
        or e.created_by = (select auth.uid())
      )
  )
);

create policy comments_update_author on public.comments
for update to authenticated
using (author_id = (select auth.uid()))
with check (author_id = (select auth.uid()));
