import { useRef, useState, type ChangeEvent } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Edit3,
  MessageSquare,
  Paperclip,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ExpenseFormSheet } from '../components/expenses/ExpenseFormSheet';
import { BalanceLabel } from '../components/groups/BalanceLabel';
import { AppShell } from '../components/layout/AppShell';
import { Avatar, Button, Card, Sheet, SkeletonCard, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import {
  addExpenseComment,
  deleteExpense,
  deleteExpenseComment,
  fetchExpenseDetail,
  fetchGroupDetail,
  removeExpenseReceipt,
  restoreExpense,
  uploadExpenseReceipt,
  type ExpenseDetailDto,
} from '../lib/api';
import { getExpenseCategoryMeta } from '../lib/expenseCategories';
import { formatINR, formatISTDateTime } from '../lib/format';
import {
  commentSchema,
  validateReceiptFile,
  type CommentFormValues,
} from '../lib/validation';

export function ExpenseDetailPage() {
  const { expenseId = '' } = useParams<{ expenseId: string }>();
  const { accessToken, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [receiptZoomOpen, setReceiptZoomOpen] = useState(false);
  const receiptInputRef = useRef<HTMLInputElement>(null);

  const expenseQuery = useQuery({
    queryKey: ['expense', expenseId, includeDeleted],
    queryFn: () => {
      if (!accessToken) throw new Error('Not authenticated');
      return fetchExpenseDetail(accessToken, expenseId, includeDeleted);
    },
    enabled: Boolean(accessToken && expenseId),
  });

  const groupId = expenseQuery.data?.group_id ?? null;
  const groupDetailQuery = useQuery({
    queryKey: ['group', groupId],
    queryFn: () => {
      if (!accessToken || !groupId) throw new Error('Group unavailable');
      return fetchGroupDetail(accessToken, groupId);
    },
    enabled: Boolean(accessToken && groupId && editOpen),
  });

  const commentForm = useForm<CommentFormValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: { body: '' },
  });

  async function invalidateExpenseCaches(saved?: ExpenseDetailDto) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      queryClient.invalidateQueries({ queryKey: ['activity'] }),
      queryClient.invalidateQueries({ queryKey: ['groups'] }),
      queryClient.invalidateQueries({ queryKey: ['friends'] }),
      queryClient.invalidateQueries({ queryKey: ['expense', expenseId] }),
      ...(saved?.group_id
        ? [queryClient.invalidateQueries({ queryKey: ['group', saved.group_id] })]
        : []),
    ]);
  }

  const restoreMutation = useMutation({
    mutationFn: () => {
      if (!accessToken) throw new Error('Not authenticated');
      return restoreExpense(accessToken, expenseId);
    },
    onSuccess: async (restored) => {
      setIncludeDeleted(false);
      queryClient.setQueryData(['expense', expenseId, false], restored);
      await invalidateExpenseCaches(restored);
      showToast({
        message: `Restored "${restored.description}"`,
        tone: 'success',
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to restore expense.',
        tone: 'danger',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!accessToken) throw new Error('Not authenticated');
      return deleteExpense(accessToken, expenseId);
    },
    onSuccess: async (deleted) => {
      setIncludeDeleted(true);
      queryClient.setQueryData(['expense', expenseId, true], deleted);
      await invalidateExpenseCaches(deleted);
      showToast({
        message: `Deleted "${deleted.description}"`,
        actionLabel: 'Undo',
        onAction: () => restoreMutation.mutate(),
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to delete expense.',
        tone: 'danger',
      });
    },
  });

  const uploadReceiptMutation = useMutation({
    mutationFn: (file: File) => {
      if (!accessToken) throw new Error('Not authenticated');
      return uploadExpenseReceipt(accessToken, expenseId, file);
    },
    onSuccess: async (updated) => {
      queryClient.setQueryData(['expense', expenseId, includeDeleted], updated);
      await invalidateExpenseCaches(updated);
      showToast({ message: 'Receipt uploaded cleanly', tone: 'success' });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Receipt upload failed.',
        tone: 'danger',
      });
    },
  });

  const removeReceiptMutation = useMutation({
    mutationFn: () => {
      if (!accessToken) throw new Error('Not authenticated');
      return removeExpenseReceipt(accessToken, expenseId);
    },
    onSuccess: async (updated) => {
      queryClient.setQueryData(['expense', expenseId, includeDeleted], updated);
      await invalidateExpenseCaches(updated);
      showToast({ message: 'Receipt removed' });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to remove receipt.',
        tone: 'danger',
      });
    },
  });

  const addCommentMutation = useMutation({
    mutationFn: (values: CommentFormValues) => {
      if (!accessToken) throw new Error('Not authenticated');
      return addExpenseComment(accessToken, expenseId, values.body);
    },
    onSuccess: async () => {
      commentForm.reset();
      await invalidateExpenseCaches(expenseQuery.data);
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to post comment.',
        tone: 'danger',
      });
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) => {
      if (!accessToken) throw new Error('Not authenticated');
      return deleteExpenseComment(accessToken, expenseId, commentId);
    },
    onSuccess: async () => {
      await invalidateExpenseCaches(expenseQuery.data);
      showToast({ message: 'Comment deleted' });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to delete comment.',
        tone: 'danger',
      });
    },
  });

  function handleReceiptSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const msg = validateReceiptFile(file);
    if (msg) {
      showToast({ message: msg, tone: 'danger' });
      event.target.value = '';
      return;
    }
    uploadReceiptMutation.mutate(file);
    event.target.value = '';
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to={
              expenseQuery.data?.group_id
                ? `/groups/${expenseQuery.data.group_id}`
                : '/friends'
            }
            className="theme-focus inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>
              {expenseQuery.data?.group_name
                ? `Back to ${expenseQuery.data.group_name}`
                : 'Back'}
            </span>
          </Link>
        </div>

        {expenseQuery.isLoading ? (
          <div className="space-y-4">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : expenseQuery.error ? (
          <Card padding="lg" className="space-y-3 border-[var(--negative-fg)]/40">
            <h1 className="font-display text-xl font-bold text-[var(--negative-fg)]">
              Expense unavailable
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              {expenseQuery.error instanceof Error
                ? expenseQuery.error.message
                : 'Could not load expense.'}
            </p>
            <Button variant="secondary" onClick={() => navigate('/dashboard')}>
              Return to Dashboard
            </Button>
          </Card>
        ) : (
          expenseQuery.data &&
          (() => {
            const exp = expenseQuery.data;
            const cat = getExpenseCategoryMeta(exp.category);
            const CatIcon = cat.Icon;
            const isDeleted = Boolean(exp.deleted_at);
            const canMutate = !isDeleted && !exp.group_archived;

            return (
              <>
                {isDeleted && (
                  <Card
                    padding="md"
                    className="flex flex-wrap items-center justify-between gap-3 border-[var(--amber-soft-fg)]/40 bg-[var(--amber-soft-bg)]"
                  >
                    <div className="space-y-0.5 text-xs text-[var(--amber-soft-fg)]">
                      <p className="font-display text-sm font-bold">
                        This expense was deleted
                      </p>
                      <p>Restore it anytime to bring balances and splits back.</p>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={restoreMutation.isPending}
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={() => restoreMutation.mutate()}
                    >
                      Restore expense
                    </Button>
                  </Card>
                )}

                <Card variant="hero" padding="lg" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        style={cat.badgeStyle}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
                      >
                        <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{cat.label}</span>
                      </span>
                      <span className="rounded-full border border-[var(--hero-subcard-border)] bg-[var(--hero-subcard-bg)] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[var(--text-hero)]">
                        {exp.split_type} split
                      </span>
                      <span className="rounded-full border border-[var(--hero-subcard-border)] bg-[var(--hero-subcard-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-hero-muted)]">
                        {exp.group_name ?? 'Direct 1:1'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <h1 className="font-display text-2xl font-bold text-[var(--text-hero)] sm:text-3xl">
                        {exp.description}
                      </h1>
                      <p className="text-xs text-[var(--text-hero-muted)]">
                        Added by {exp.creator_name} · {formatISTDateTime(exp.occurred_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-3xl font-bold tabular-nums text-[var(--text-hero)]">
                        {formatINR(exp.amount_paise)}
                      </p>
                      <BalanceLabel
                        paise={exp.your_net_paise}
                        positivePrefix="You lent"
                        negativePrefix="You borrowed"
                        zeroLabel="Settled for you"
                        className="text-sm"
                      />
                    </div>
                  </div>

                  {canMutate && (
                    <div className="flex flex-wrap gap-2 border-t border-[var(--hero-subcard-border)] pt-4">
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Edit3 className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setEditOpen(true)}
                      >
                        Edit expense
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        loading={deleteMutation.isPending}
                        leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => deleteMutation.mutate()}
                      >
                        Delete
                      </Button>
                    </div>
                  )}
                </Card>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Paid by */}
                  <Card padding="lg" className="space-y-3">
                    <h2 className="font-display text-base font-bold">
                      Paid by ({exp.payers.length})
                    </h2>
                    <div className="space-y-2.5">
                      {exp.payers.map((payer) => (
                        <div
                          key={payer.user_id}
                          className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar
                              name={payer.full_name}
                              src={payer.avatar_url}
                              size="sm"
                            />
                            <span className="truncate text-sm font-semibold">
                              {payer.user_id === profile?.id
                                ? `${payer.full_name} (You)`
                                : payer.full_name}
                            </span>
                          </div>
                          <span className="font-display text-sm font-bold tabular-nums text-[var(--positive-fg)]">
                            {formatINR(payer.amount_paise)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </Card>

                  {/* Splits */}
                  <Card padding="lg" className="space-y-3">
                    <h2 className="font-display text-base font-bold">
                      Split breakdown ({exp.splits.length})
                    </h2>
                    <div className="space-y-2.5">
                      {exp.splits.map((split) => (
                        <div
                          key={split.user_id}
                          className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar
                              name={split.full_name}
                              src={split.avatar_url}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <span className="block truncate text-sm font-semibold">
                                {split.user_id === profile?.id
                                  ? `${split.full_name} (You)`
                                  : split.full_name}
                              </span>
                              {split.percentage_bp != null && (
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  {(split.percentage_bp / 100).toFixed(2)}%
                                </span>
                              )}
                              {split.shares != null && (
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  {split.shares} {split.shares === 1 ? 'share' : 'shares'}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="font-display text-sm font-bold tabular-nums">
                            {formatINR(split.amount_paise)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>

                {exp.notes && (
                  <Card padding="md" className="space-y-1">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Notes
                    </h2>
                    <p className="text-sm text-[var(--text-primary)]">{exp.notes}</p>
                  </Card>
                )}

                {/* Receipt Card */}
                <Card padding="lg" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Paperclip
                        className="h-4 w-4 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                      <h2 className="font-display text-base font-bold">Receipt photo</h2>
                    </div>

                    {canMutate && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={receiptInputRef}
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          className="sr-only"
                          aria-label="Upload receipt image"
                          onChange={handleReceiptSelect}
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={uploadReceiptMutation.isPending}
                          leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => receiptInputRef.current?.click()}
                        >
                          {exp.has_receipt ? 'Replace receipt' : 'Attach receipt'}
                        </Button>
                        {exp.has_receipt && (
                          <Button
                            variant="ghost"
                            size="sm"
                            loading={removeReceiptMutation.isPending}
                            onClick={() => removeReceiptMutation.mutate()}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {exp.receipt_url ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setReceiptZoomOpen(true)}
                        aria-label="Enlarge receipt image"
                        className="theme-focus group relative inline-flex min-h-[96px] min-w-[160px] items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-raised)] p-2"
                      >
                        <img
                          src={exp.receipt_url}
                          alt={`Receipt for ${exp.description}`}
                          className="max-h-64 min-h-[64px] w-auto object-contain"
                        />
                        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
                          <ZoomIn className="h-3 w-3" aria-hidden="true" />
                          <span>Zoom</span>
                        </span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      No receipt image attached yet. Stored privately up to 5 MB.
                    </p>
                  )}
                </Card>

                {/* Comments Card */}
                <Card padding="lg" className="space-y-4">
                  <div className="flex items-center gap-2">
                    <MessageSquare
                      className="h-4 w-4 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    <h2 className="font-display text-base font-bold">
                      Comments ({exp.comments.length})
                    </h2>
                  </div>

                  {exp.comments.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No comments yet — leave a note about items, tax, or payment.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {exp.comments.map((comment) => (
                        <div
                          key={comment.id}
                          className="flex items-start justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3.5 py-2.5"
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <Avatar
                              name={comment.author_name}
                              src={comment.author_avatar_url}
                              size="sm"
                            />
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold">
                                  {comment.author_name}
                                </span>
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  {formatISTDateTime(comment.created_at)}
                                </span>
                              </div>
                              <p className="text-sm text-[var(--text-primary)]">
                                {comment.body}
                              </p>
                            </div>
                          </div>

                          {comment.can_delete && !isDeleted && (
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Delete comment by ${comment.author_name}`}
                              loading={deleteCommentMutation.isPending}
                              onClick={() => deleteCommentMutation.mutate(comment.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {canMutate && (
                    <form
                      onSubmit={commentForm.handleSubmit((values) =>
                        addCommentMutation.mutate(values)
                      )}
                      className="flex flex-wrap items-start gap-2 pt-1"
                      noValidate
                    >
                      <div className="min-w-0 flex-1">
                        <label htmlFor="expense-comment-input" className="sr-only">
                          Add a comment
                        </label>
                        <input
                          id="expense-comment-input"
                          type="text"
                          placeholder="Add a comment..."
                          className="theme-focus min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                          {...commentForm.register('body')}
                        />
                        {commentForm.formState.errors.body?.message && (
                          <p
                            role="alert"
                            className="mt-1 text-xs font-semibold text-[var(--negative-fg)]"
                          >
                            {commentForm.formState.errors.body.message}
                          </p>
                        )}
                      </div>
                      <Button
                        type="submit"
                        variant="primary"
                        size="md"
                        loading={addCommentMutation.isPending}
                        leftIcon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Post
                      </Button>
                    </form>
                  )}
                </Card>

                <ExpenseFormSheet
                  open={editOpen}
                  onClose={() => setEditOpen(false)}
                  expense={exp}
                  group={
                    exp.group_id && groupDetailQuery.data
                      ? {
                          id: groupDetailQuery.data.id,
                          name: groupDetailQuery.data.name,
                          members: groupDetailQuery.data.members.map((m) => ({
                            user_id: m.user_id,
                            full_name: m.full_name,
                          })),
                        }
                      : undefined
                  }
                />

                <Sheet
                  open={receiptZoomOpen}
                  onClose={() => setReceiptZoomOpen(false)}
                  title={`Receipt — ${exp.description}`}
                  subtitle={formatISTDateTime(exp.occurred_at)}
                >
                  {exp.receipt_url && (
                    <img
                      src={exp.receipt_url}
                      alt={`Full receipt for ${exp.description}`}
                      className="mx-auto max-h-[70dvh] w-auto rounded-[var(--radius-control)] object-contain"
                    />
                  )}
                </Sheet>
              </>
            );
          })()
        )}
      </div>
    </AppShell>
  );
}
