import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Ban,
  Check,
  Copy,
  Edit3,
  Link2,
  LogOut,
  Plus,
  ReceiptIndianRupee,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ExpenseFormSheet } from '../components/expenses/ExpenseFormSheet';
import { ExpenseRowCard } from '../components/expenses/ExpenseRowCard';
import { BalanceLabel } from '../components/groups/BalanceLabel';
import { AppShell } from '../components/layout/AppShell';
import {
  Avatar,
  AvatarStack,
  Button,
  Card,
  Input,
  Sheet,
  SkeletonCard,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import {
  addGroupMember,
  archiveGroup,
  createGroupInvite,
  deleteExpense,
  fetchExpenses,
  fetchGroupDetail,
  leaveGroup,
  removeGroupMember,
  restoreExpense,
  revokeGroupInvite,
  unarchiveGroup,
  updateGroup,
  updateGroupMemberRole,
  type ExpenseCategoryDto,
  type ExpenseSummaryDto,
  type GroupDetailDto,
  type GroupMemberDto,
} from '../lib/api';
import { EXPENSE_CATEGORIES } from '../lib/expenseCategories';
import { formatINR, formatISTDateTime } from '../lib/format';
import {
  GROUP_TYPE_LIST,
  getGroupTypeMeta,
  type GroupTypeValue,
} from '../lib/groupTypes';
import {
  emailInviteSchema,
  groupFormSchema,
  type EmailInviteValues,
  type GroupFormValues,
} from '../lib/validation';

type DetailTab = 'expenses' | 'members' | 'invites' | 'overview';

export function GroupDetailPage() {
  const { groupId = '' } = useParams<{ groupId: string }>();
  const { accessToken, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<DetailTab>('expenses');
  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [addMemberError, setAddMemberError] = useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [hasLeftGroup, setHasLeftGroup] = useState(false);
  const [confirmRemoveMember, setConfirmRemoveMember] = useState<GroupMemberDto | null>(
    null
  );

  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseSummaryDto | null>(null);
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategoryDto | ''>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const groupQuery = useQuery({
    queryKey: ['group', groupId],
    queryFn: () => {
      if (!accessToken) throw new Error('Not authenticated');
      return fetchGroupDetail(accessToken, groupId);
    },
    enabled: Boolean(accessToken && groupId && !hasLeftGroup),
  });

  const expensesQuery = useInfiniteQuery({
    queryKey: [
      'expenses',
      'group',
      groupId,
      expenseSearch.trim(),
      expenseCategory,
      dateFrom,
      dateTo,
    ],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      if (!accessToken) throw new Error('Not authenticated');
      return fetchExpenses(accessToken, {
        groupId,
        q: expenseSearch.trim() || undefined,
        category: expenseCategory || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        cursor: pageParam,
        limit: 15,
      });
    },
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    enabled: Boolean(accessToken && groupId && !hasLeftGroup),
  });

  const groupExpenses = expensesQuery.data?.pages.flatMap((p) => p.expenses) ?? [];

  const editForm = useForm<GroupFormValues>({
    resolver: zodResolver(groupFormSchema),
    defaultValues: { name: '', groupType: 'trip', simplifyDebts: true },
  });
  const selectedType = useWatch({ control: editForm.control, name: 'groupType' });
  const simplifyDebts = useWatch({ control: editForm.control, name: 'simplifyDebts' });

  const addMemberForm = useForm<EmailInviteValues>({
    resolver: zodResolver(emailInviteSchema),
    defaultValues: { email: '' },
  });

  async function syncGroupCache(updated: GroupDetailDto) {
    queryClient.setQueryData(['group', groupId], updated);
    await queryClient.invalidateQueries({ queryKey: ['groups'] });
  }

  const updateMutation = useMutation({
    mutationFn: (values: GroupFormValues) => {
      if (!accessToken) throw new Error('Not authenticated');
      return updateGroup(accessToken, groupId, {
        name: values.name.trim(),
        group_type: values.groupType,
        simplify_debts: values.simplifyDebts,
      });
    },
    onSuccess: async (updated) => {
      await syncGroupCache(updated);
      setEditOpen(false);
      showToast({ message: `Updated "${updated.name}"`, tone: 'success' });
    },
    onError: (err) => {
      setEditError(err instanceof Error ? err.message : 'Unable to update group.');
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (archive: boolean) => {
      if (!accessToken) throw new Error('Not authenticated');
      return archive
        ? archiveGroup(accessToken, groupId)
        : unarchiveGroup(accessToken, groupId);
    },
    onSuccess: async (updated) => {
      await syncGroupCache(updated);
      showToast({
        message: updated.archived_at ? 'Group archived' : 'Group restored to active',
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to change archive status.',
        tone: 'danger',
      });
    },
  });

  const leaveMutation = useMutation({
    mutationFn: () => {
      if (!accessToken) throw new Error('Not authenticated');
      return leaveGroup(accessToken, groupId);
    },
    onSuccess: async () => {
      setHasLeftGroup(true);
      setLeaveOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['groups'] });
      showToast({ message: 'Left group cleanly' });
      navigate('/groups', { replace: true });
    },
    onError: (err) => {
      setLeaveError(err instanceof Error ? err.message : 'Unable to leave group.');
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: (values: EmailInviteValues) => {
      if (!accessToken) throw new Error('Not authenticated');
      return addGroupMember(accessToken, groupId, { email: values.email });
    },
    onSuccess: async (updated) => {
      await syncGroupCache(updated);
      addMemberForm.reset();
      setAddMemberOpen(false);
      showToast({ message: 'Member added to group', tone: 'success' });
    },
    onError: (err) => {
      setAddMemberError(err instanceof Error ? err.message : 'Unable to add member.');
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({
      memberUserId,
      role,
    }: {
      memberUserId: string;
      role: 'admin' | 'member';
    }) => {
      if (!accessToken) throw new Error('Not authenticated');
      return updateGroupMemberRole(accessToken, groupId, memberUserId, role);
    },
    onSuccess: async (updated) => {
      await syncGroupCache(updated);
      showToast({ message: 'Updated member role', tone: 'success' });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to update role.',
        tone: 'danger',
      });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (memberUserId: string) => {
      if (!accessToken) throw new Error('Not authenticated');
      return removeGroupMember(accessToken, groupId, memberUserId);
    },
    onSuccess: async (updated) => {
      await syncGroupCache(updated);
      setConfirmRemoveMember(null);
      showToast({ message: 'Member removed from group' });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to remove member.',
        tone: 'danger',
      });
    },
  });

  const createInviteMutation = useMutation({
    mutationFn: () => {
      if (!accessToken) throw new Error('Not authenticated');
      return createGroupInvite(accessToken, groupId, 168);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      showToast({ message: 'Created 7-day invite link', tone: 'success' });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to create invite.',
        tone: 'danger',
      });
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (inviteId: string) => {
      if (!accessToken) throw new Error('Not authenticated');
      return revokeGroupInvite(accessToken, groupId, inviteId);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      showToast({ message: 'Invite link revoked' });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to revoke invite.',
        tone: 'danger',
      });
    },
  });

  const restoreExpenseMutation = useMutation({
    mutationFn: (expenseId: string) => {
      if (!accessToken) throw new Error('Not authenticated');
      return restoreExpense(accessToken, expenseId);
    },
    onSuccess: async (restored) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['group', groupId] }),
        queryClient.invalidateQueries({ queryKey: ['groups'] }),
      ]);
      showToast({ message: `Restored "${restored.description}"`, tone: 'success' });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to restore expense.',
        tone: 'danger',
      });
    },
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: (item: ExpenseSummaryDto) => {
      if (!accessToken) throw new Error('Not authenticated');
      return deleteExpense(accessToken, item.id);
    },
    onSuccess: async (deleted) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['group', groupId] }),
        queryClient.invalidateQueries({ queryKey: ['groups'] }),
      ]);
      showToast({
        message: `Deleted "${deleted.description}"`,
        actionLabel: 'Undo',
        onAction: () => restoreExpenseMutation.mutate(deleted.id),
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to delete expense.',
        tone: 'danger',
      });
    },
  });

  async function copyText(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast({ message: `${label} copied`, tone: 'success' });
    } catch {
      showToast({ message: `Copy manually: ${text}` });
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          to="/groups"
          className="theme-focus inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Groups</span>
        </Link>

        {groupQuery.isLoading ? (
          <div className="space-y-4">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : groupQuery.error ? (
          <Card padding="lg" className="space-y-3 border-[var(--negative-fg)]/40">
            <h1 className="font-display text-xl font-bold text-[var(--negative-fg)]">
              Could not open this group
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              {groupQuery.error instanceof Error
                ? groupQuery.error.message
                : 'Group unavailable'}
            </p>
            <Button variant="secondary" onClick={() => navigate('/groups')}>
              Return to Groups
            </Button>
          </Card>
        ) : (
          groupQuery.data &&
          (() => {
            const group = groupQuery.data;
            const meta = getGroupTypeMeta(group.group_type);
            const TypeIcon = meta.Icon;
            const isAdmin = group.my_role === 'admin';
            const isArchived = Boolean(group.archived_at);
            const adminCount = group.members.filter((m) => m.role === 'admin').length;
            const soleAdminBlocked =
              isAdmin && adminCount <= 1 && group.members.length > 1;
            const canLeaveZero = group.my_net_paise === 0 && !soleAdminBlocked;

            return (
              <>
                <Card variant="hero" padding="lg" className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          style={meta.badgeStyle}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        >
                          <TypeIcon className="h-3 w-3" aria-hidden="true" />
                          <span>{meta.label}</span>
                        </span>
                        <span className="rounded-full border border-[var(--hero-subcard-border)] bg-[var(--hero-subcard-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-hero-muted)]">
                          {group.simplify_debts
                            ? 'Simplify debts ON'
                            : 'Simplify debts OFF'}
                        </span>
                        {isArchived && (
                          <span className="rounded-full bg-[var(--amber-soft-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--amber-soft-fg)]">
                            Archived
                          </span>
                        )}
                      </div>

                      <h1 className="font-display text-2xl font-bold sm:text-3xl text-[var(--text-hero)]">
                        {group.name}
                      </h1>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-hero-muted)]">
                        <AvatarStack names={group.members.map((m) => m.full_name)} />
                        <span>
                          {group.members.length}{' '}
                          {group.members.length === 1 ? 'member' : 'members'} · Your role:{' '}
                          <strong className="text-[var(--text-hero)]">
                            {isAdmin ? 'Admin' : 'Member'}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="rounded-[var(--radius-control)] border border-[var(--hero-subcard-border)] bg-[var(--hero-subcard-bg)] px-4 py-3 text-right">
                      <p className="text-[11px] font-semibold text-[var(--text-hero-muted)]">
                        Your group net balance
                      </p>
                      <BalanceLabel
                        paise={group.my_net_paise}
                        className="text-xl sm:text-2xl"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {!isArchived && (
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => {
                          setEditingExpense(null);
                          setExpenseSheetOpen(true);
                        }}
                      >
                        Add expense
                      </Button>
                    )}

                    {isAdmin && !isArchived && (
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Edit3 className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => {
                          setEditError(null);
                          editForm.reset({
                            name: group.name,
                            groupType: group.group_type,
                            simplifyDebts: group.simplify_debts,
                          });
                          setEditOpen(true);
                        }}
                      >
                        Group settings
                      </Button>
                    )}

                    {isAdmin && (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={archiveMutation.isPending}
                        leftIcon={
                          isArchived ? (
                            <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                          )
                        }
                        onClick={() => archiveMutation.mutate(!isArchived)}
                      >
                        {isArchived ? 'Unarchive group' : 'Archive group'}
                      </Button>
                    )}

                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => {
                        setLeaveError(null);
                        setLeaveOpen(true);
                      }}
                    >
                      Leave group
                    </Button>
                  </div>
                </Card>

                <div
                  role="tablist"
                  aria-label="Group sections"
                  className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-2"
                >
                  {(
                    [
                      ['expenses', `Expenses (${groupExpenses.length})`],
                      ['members', `Members (${group.members.length})`],
                      ['invites', `Invites (${group.invites.length})`],
                      ['overview', 'Overview'],
                    ] as const
                  ).map(([id, label]) => {
                    const active = tab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setTab(id)}
                        className={`theme-focus min-h-[44px] rounded-[var(--radius-control)] border px-4 text-xs font-bold transition-colors ${
                          active
                            ? 'border-[var(--accent-ring)] bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {tab === 'expenses' && (
                  <div role="tabpanel" className="space-y-4">
                    <Card padding="md" className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Input
                          label="Search expenses"
                          placeholder="Search description or notes..."
                          leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
                          value={expenseSearch}
                          onChange={(e) => setExpenseSearch(e.target.value)}
                        />

                        <div className="space-y-1.5">
                          <label
                            htmlFor="group-expense-category"
                            className="block text-xs font-semibold text-[var(--text-muted)]"
                          >
                            Category
                          </label>
                          <select
                            id="group-expense-category"
                            value={expenseCategory}
                            onChange={(e) =>
                              setExpenseCategory(
                                e.target.value as ExpenseCategoryDto | ''
                              )
                            }
                            className="theme-focus min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3 text-sm text-[var(--text-primary)]"
                          >
                            <option value="">All categories</option>
                            {EXPENSE_CATEGORIES.map((item) => (
                              <option key={item.value} value={item.value}>
                                {item.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <Input
                          label="From date (IST)"
                          type="date"
                          value={dateFrom}
                          onChange={(e) => setDateFrom(e.target.value)}
                        />

                        <Input
                          label="To date (IST)"
                          type="date"
                          value={dateTo}
                          onChange={(e) => setDateTo(e.target.value)}
                        />
                      </div>

                      {(expenseSearch || expenseCategory || dateFrom || dateTo) && (
                        <div className="flex justify-end">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setExpenseSearch('');
                              setExpenseCategory('');
                              setDateFrom('');
                              setDateTo('');
                            }}
                          >
                            Clear filters
                          </Button>
                        </div>
                      )}
                    </Card>

                    {expensesQuery.isLoading ? (
                      <div className="space-y-3">
                        <SkeletonCard />
                        <SkeletonCard />
                      </div>
                    ) : expensesQuery.error ? (
                      <Card
                        padding="lg"
                        className="space-y-3 border-[var(--negative-fg)]/40"
                      >
                        <h2 className="font-display text-base font-bold text-[var(--negative-fg)]">
                          Could not load group expenses
                        </h2>
                        <Button
                          variant="secondary"
                          onClick={() => void expensesQuery.refetch()}
                        >
                          Retry
                        </Button>
                      </Card>
                    ) : groupExpenses.length === 0 ? (
                      <Card padding="lg" className="space-y-3 text-center">
                        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-raised)] text-[var(--text-muted)]">
                          <ReceiptIndianRupee className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <h2 className="font-display text-lg font-bold">
                          {expenseSearch || expenseCategory || dateFrom || dateTo
                            ? 'No matching expenses'
                            : 'No expenses in this group yet'}
                        </h2>
                        <p className="mx-auto max-w-md text-sm text-[var(--text-muted)]">
                          {expenseSearch || expenseCategory || dateFrom || dateTo
                            ? 'Adjust your search or date filters to view earlier bills.'
                            : 'Record who paid and split equally, by exact rupee amounts, percentages, or shares.'}
                        </p>
                        {!isArchived &&
                          !expenseSearch &&
                          !expenseCategory &&
                          !dateFrom &&
                          !dateTo && (
                            <div className="pt-1">
                              <Button
                                variant="primary"
                                onClick={() => {
                                  setEditingExpense(null);
                                  setExpenseSheetOpen(true);
                                }}
                              >
                                Add expense
                              </Button>
                            </div>
                          )}
                      </Card>
                    ) : (
                      <div className="space-y-3">
                        {groupExpenses.map((item) => (
                          <ExpenseRowCard
                            key={item.id}
                            expense={item}
                            currentUserId={profile?.id ?? ''}
                            onEdit={(target) => {
                              setEditingExpense(target);
                              setExpenseSheetOpen(true);
                            }}
                            onDelete={(target) => deleteExpenseMutation.mutate(target)}
                            deletingId={
                              deleteExpenseMutation.isPending
                                ? (deleteExpenseMutation.variables?.id ?? null)
                                : null
                            }
                          />
                        ))}

                        {expensesQuery.hasNextPage && (
                          <div className="flex justify-center pt-2">
                            <Button
                              variant="secondary"
                              loading={expensesQuery.isFetchingNextPage}
                              onClick={() => void expensesQuery.fetchNextPage()}
                            >
                              Load more expenses
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'members' && (
                  <div role="tabpanel" className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-bold">Group members</h2>
                      {isAdmin && !isArchived && (
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={
                            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          }
                          onClick={() => {
                            setAddMemberError(null);
                            addMemberForm.reset();
                            setAddMemberOpen(true);
                          }}
                        >
                          Add member by email
                        </Button>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {group.members.map((member) => {
                        const isSelf = member.user_id === profile?.id;
                        return (
                          <Card
                            key={member.user_id}
                            padding="md"
                            className="flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar
                                name={member.full_name}
                                src={member.avatar_url}
                                size="md"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate font-display text-sm font-bold">
                                    {member.full_name}
                                    {isSelf ? ' (You)' : ''}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                      member.role === 'admin'
                                        ? 'bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]'
                                        : 'bg-[var(--bg-raised)] text-[var(--text-muted)]'
                                    }`}
                                  >
                                    {member.role === 'admin' ? 'Admin' : 'Member'}
                                  </span>
                                </div>
                                <p className="truncate text-xs text-[var(--text-muted)]">
                                  {member.email}
                                  {member.upi_id ? ` · ${member.upi_id}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <BalanceLabel
                                paise={member.net_paise}
                                positivePrefix="Gets back"
                                negativePrefix="Owes"
                                className="text-xs"
                              />

                              {isAdmin && !isArchived && !isSelf && (
                                <>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={roleMutation.isPending}
                                    leftIcon={
                                      member.role === 'admin' ? (
                                        <ShieldOff
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <Shield
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                      )
                                    }
                                    onClick={() =>
                                      roleMutation.mutate({
                                        memberUserId: member.user_id,
                                        role:
                                          member.role === 'admin' ? 'member' : 'admin',
                                      })
                                    }
                                  >
                                    {member.role === 'admin' ? 'Demote' : 'Make admin'}
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    leftIcon={
                                      <Trash2
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    }
                                    onClick={() => setConfirmRemoveMember(member)}
                                  >
                                    Remove
                                  </Button>
                                </>
                              )}
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                )}

                {tab === 'invites' && (
                  <div role="tabpanel" className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-lg font-bold">
                          Group invite links
                        </h2>
                        <p className="text-xs text-[var(--text-muted)]">
                          Share an invite code or /join link so verified friends can join.
                        </p>
                      </div>
                      {isAdmin && !isArchived && (
                        <Button
                          variant="primary"
                          size="sm"
                          loading={createInviteMutation.isPending}
                          leftIcon={<Link2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => createInviteMutation.mutate()}
                        >
                          Generate invite link
                        </Button>
                      )}
                    </div>

                    {group.invites.length === 0 ? (
                      <Card padding="lg" className="text-center space-y-2">
                        <p className="font-display text-base font-bold">No invites yet</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {isAdmin
                            ? 'Generate a 7-day invite link to bring roommates or trip friends into this group.'
                            : 'Ask a group admin to generate a shareable invite link.'}
                        </p>
                      </Card>
                    ) : (
                      <div className="space-y-2.5">
                        {group.invites.map((invite) => {
                          const shareUrl =
                            typeof window !== 'undefined'
                              ? `${window.location.origin}${invite.invite_path}`
                              : invite.invite_path;
                          const active = invite.status === 'active';

                          return (
                            <Card
                              key={invite.id}
                              padding="md"
                              className="flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <code className="rounded bg-[var(--bg-raised)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">
                                    {invite.code}
                                  </code>
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                      active
                                        ? 'bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]'
                                        : 'bg-[var(--negative-soft-bg)] text-[var(--negative-soft-fg)]'
                                    }`}
                                  >
                                    {invite.status}
                                  </span>
                                </div>
                                <p className="truncate text-xs text-[var(--text-muted)]">
                                  {shareUrl} · Expires{' '}
                                  {formatISTDateTime(invite.expires_at)}
                                </p>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {active && (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    leftIcon={
                                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    }
                                    onClick={() => void copyText('Invite link', shareUrl)}
                                  >
                                    Copy link
                                  </Button>
                                )}
                                {isAdmin && active && (
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    loading={revokeInviteMutation.isPending}
                                    leftIcon={
                                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                    }
                                    onClick={() => revokeInviteMutation.mutate(invite.id)}
                                  >
                                    Revoke
                                  </Button>
                                )}
                              </div>
                            </Card>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'overview' && (
                  <div role="tabpanel" className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Card padding="md" className="space-y-1.5">
                      <p className="text-xs font-semibold text-[var(--text-muted)]">
                        Total group spend
                      </p>
                      <p className="font-display text-2xl font-bold tabular-nums">
                        {formatINR(group.total_spend_paise)}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        Computed dynamically from active expenses in integer paise.
                      </p>
                    </Card>
                    <Card padding="md" className="space-y-1.5">
                      <p className="text-xs font-semibold text-[var(--text-muted)]">
                        Your group status
                      </p>
                      <p className="font-display text-xl font-bold">
                        Role: {group.my_role === 'admin' ? 'Admin' : 'Member'}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        Created {formatISTDateTime(group.created_at)}
                      </p>
                    </Card>
                  </div>
                )}

                {/* Rename & Settings Sheet */}
                <Sheet
                  open={editOpen}
                  onClose={() => setEditOpen(false)}
                  title="Group settings"
                  subtitle="Update the group name, category, or debt simplification preference."
                >
                  <form
                    onSubmit={editForm.handleSubmit((vals) =>
                      updateMutation.mutate(vals)
                    )}
                    className="space-y-4"
                    noValidate
                  >
                    {editError && (
                      <div
                        role="alert"
                        className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--negative-soft-fg)]"
                      >
                        {editError}
                      </div>
                    )}

                    <Input
                      label="Group name"
                      error={editForm.formState.errors.name?.message}
                      {...editForm.register('name')}
                    />

                    <div className="space-y-2">
                      <span className="block text-xs font-semibold text-[var(--text-muted)]">
                        Group type
                      </span>
                      <div
                        role="radiogroup"
                        aria-label="Edit group type"
                        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                      >
                        {GROUP_TYPE_LIST.map(({ value, label, Icon }) => {
                          const checked = selectedType === value;
                          return (
                            <button
                              key={value}
                              type="button"
                              role="radio"
                              aria-checked={checked}
                              onClick={() =>
                                editForm.setValue('groupType', value as GroupTypeValue)
                              }
                              className={`theme-focus flex min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold ${
                                checked
                                  ? 'border-[var(--accent-ring)] bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-raised)] text-[var(--text-primary)]'
                              }`}
                            >
                              <span className="flex items-center gap-1.5">
                                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{label}</span>
                              </span>
                              {checked && (
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3.5 py-2.5">
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        Simplify group debts
                      </span>
                      <input
                        type="checkbox"
                        checked={simplifyDebts}
                        onChange={(e) =>
                          editForm.setValue('simplifyDebts', e.target.checked)
                        }
                        className="theme-focus h-5 w-5 rounded accent-[var(--positive-fg)]"
                      />
                    </label>

                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" onClick={() => setEditOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        loading={updateMutation.isPending}
                      >
                        Save changes
                      </Button>
                    </div>
                  </form>
                </Sheet>

                {/* Add Member by Email Sheet */}
                <Sheet
                  open={addMemberOpen}
                  onClose={() => setAddMemberOpen(false)}
                  title="Add verified member"
                  subtitle="Add an existing SplitIt account by email, or generate an invite link."
                >
                  <form
                    onSubmit={addMemberForm.handleSubmit((vals) =>
                      addMemberMutation.mutate(vals)
                    )}
                    className="space-y-4"
                    noValidate
                  >
                    {addMemberError && (
                      <div
                        role="alert"
                        className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--negative-soft-fg)]"
                      >
                        {addMemberError}
                      </div>
                    )}
                    <Input
                      label="Member email"
                      type="email"
                      placeholder="priya@iitr.ac.in"
                      error={addMemberForm.formState.errors.email?.message}
                      {...addMemberForm.register('email')}
                    />
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" onClick={() => setAddMemberOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        loading={addMemberMutation.isPending}
                      >
                        Add member
                      </Button>
                    </div>
                  </form>
                </Sheet>

                {/* Leave Group Sheet */}
                <Sheet
                  open={leaveOpen}
                  onClose={() => setLeaveOpen(false)}
                  title={`Leave ${group.name}?`}
                  subtitle="Members may only leave once their group balance equals ₹0.00."
                >
                  <div className="space-y-4">
                    {leaveError && (
                      <div
                        role="alert"
                        className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--negative-soft-fg)]"
                      >
                        {leaveError}
                      </div>
                    )}

                    {group.my_net_paise !== 0 ? (
                      <div
                        role="alert"
                        className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-3 text-xs font-semibold text-[var(--negative-soft-fg)]"
                      >
                        Your current balance is {formatINR(Math.abs(group.my_net_paise))}.
                        Settle your balance to ₹0.00 before leaving this group.
                      </div>
                    ) : soleAdminBlocked ? (
                      <div
                        role="alert"
                        className="rounded-[var(--radius-control)] bg-[var(--amber-soft-bg)] px-3.5 py-3 text-xs font-semibold text-[var(--amber-soft-fg)]"
                      >
                        You are the only admin while other members remain. Promote another
                        member to Admin first, or archive this group instead.
                      </div>
                    ) : (
                      <p className="text-sm text-[var(--text-muted)]">
                        Your group balance is ₹0.00. You can leave now and rejoin later
                        using a new invite link.
                      </p>
                    )}

                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" onClick={() => setLeaveOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        variant="danger"
                        disabled={!canLeaveZero}
                        loading={leaveMutation.isPending}
                        onClick={() => leaveMutation.mutate()}
                      >
                        Confirm leave
                      </Button>
                    </div>
                  </div>
                </Sheet>

                {/* Remove Member Sheet */}
                <Sheet
                  open={Boolean(confirmRemoveMember)}
                  onClose={() => setConfirmRemoveMember(null)}
                  title="Remove member"
                  subtitle="A member can only be removed once their balance is settled."
                >
                  {confirmRemoveMember && (
                    <div className="space-y-4">
                      {confirmRemoveMember.net_paise !== 0 ? (
                        <div
                          role="alert"
                          className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-3 text-xs font-semibold text-[var(--negative-soft-fg)]"
                        >
                          {confirmRemoveMember.full_name} has an unsettled balance of{' '}
                          {formatINR(Math.abs(confirmRemoveMember.net_paise))}. Settle to
                          ₹0.00 before removing.
                        </div>
                      ) : (
                        <p className="text-sm text-[var(--text-muted)]">
                          Remove{' '}
                          <strong className="text-[var(--text-primary)]">
                            {confirmRemoveMember.full_name}
                          </strong>{' '}
                          from {group.name}? Their balance is ₹0.00.
                        </p>
                      )}
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          onClick={() => setConfirmRemoveMember(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          variant="danger"
                          disabled={confirmRemoveMember.net_paise !== 0}
                          loading={removeMemberMutation.isPending}
                          onClick={() =>
                            removeMemberMutation.mutate(confirmRemoveMember.user_id)
                          }
                        >
                          Confirm remove
                        </Button>
                      </div>
                    </div>
                  )}
                </Sheet>

                <ExpenseFormSheet
                  open={expenseSheetOpen}
                  onClose={() => {
                    setExpenseSheetOpen(false);
                    setEditingExpense(null);
                  }}
                  expense={editingExpense}
                  group={{
                    id: group.id,
                    name: group.name,
                    members: group.members.map((m) => ({
                      user_id: m.user_id,
                      full_name: m.full_name,
                    })),
                  }}
                />
              </>
            );
          })()
        )}
      </div>
    </AppShell>
  );
}
