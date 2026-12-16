-- Partial performance indexes for friendships, expenses, splits, and comments

create unique index if not exists uq_friendships_active_pair
  on public.friendships (
    least(requester_id, addressee_id),
    greatest(requester_id, addressee_id)
  )
  where deleted_at is null;

create index if not exists idx_friendships_active_requester
  on public.friendships (requester_id, status)
  where deleted_at is null;

create index if not exists idx_friendships_active_addressee
  on public.friendships (addressee_id, status)
  where deleted_at is null;

create index if not exists idx_expenses_active_group_occurred
  on public.expenses (group_id, occurred_at desc, id desc)
  where deleted_at is null;

create index if not exists idx_expenses_active_direct_occurred
  on public.expenses (occurred_at desc, id desc)
  where group_id is null and deleted_at is null;

create index if not exists idx_expenses_active_category
  on public.expenses (category)
  where deleted_at is null;

create index if not exists idx_comments_active_expense_created
  on public.comments (expense_id, created_at asc, id asc)
  where deleted_at is null;
