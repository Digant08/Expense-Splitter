import { Edit3, MessageSquare, Paperclip, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ExpenseSummaryDto } from '../../lib/api';
import { getExpenseCategoryMeta } from '../../lib/expenseCategories';
import { formatINR, formatISTDateTime } from '../../lib/format';
import { BalanceLabel } from '../groups/BalanceLabel';
import { Button, Card } from '../ui';

export interface ExpenseRowCardProps {
  expense: ExpenseSummaryDto;
  currentUserId: string;
  showGroupBadge?: boolean;
  onEdit?: (expense: ExpenseSummaryDto) => void;
  onDelete?: (expense: ExpenseSummaryDto) => void;
  deletingId?: string | null;
}

function summarizePayers(expense: ExpenseSummaryDto, currentUserId: string): string {
  if (expense.payers.length === 0) {
    return `Paid ${formatINR(expense.amount_paise)}`;
  }
  if (expense.payers.length === 1) {
    const first = expense.payers[0];
    if (!first) return `Paid ${formatINR(expense.amount_paise)}`;
    const actor = first.user_id === currentUserId ? 'You' : first.full_name;
    return `${actor} paid ${formatINR(expense.amount_paise)}`;
  }
  const first = expense.payers[0];
  const actor =
    first && first.user_id === currentUserId ? 'You' : (first?.full_name ?? 'Member');
  return `${actor} + ${expense.payers.length - 1} other paid ${formatINR(expense.amount_paise)}`;
}

export function ExpenseRowCard({
  expense,
  currentUserId,
  showGroupBadge = false,
  onEdit,
  onDelete,
  deletingId,
}: ExpenseRowCardProps) {
  const cat = getExpenseCategoryMeta(expense.category);
  const CatIcon = cat.Icon;
  const payerText = summarizePayers(expense, currentUserId);
  const canMutate = !expense.group_archived && !expense.deleted_at;

  return (
    <Card padding="md" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span
            style={cat.badgeStyle}
            className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)]"
            aria-hidden="true"
          >
            <CatIcon className="h-4 w-4" />
          </span>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/expenses/${expense.id}`}
                className="theme-focus truncate font-display text-base font-bold text-[var(--text-primary)] hover:underline"
              >
                {expense.description}
              </Link>
              <span
                style={cat.badgeStyle}
                className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
              >
                {cat.label}
              </span>
              {showGroupBadge && (
                <span className="rounded-full bg-[var(--bg-raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                  {expense.group_name ?? 'Direct 1:1'}
                </span>
              )}
            </div>

            <p className="text-xs text-[var(--text-muted)]">{payerText}</p>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
              <span>{formatISTDateTime(expense.occurred_at)}</span>
              <span className="capitalize">Split: {expense.split_type}</span>
              {expense.has_receipt && (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                  <Paperclip className="h-3 w-3" aria-hidden="true" />
                  <span>Receipt</span>
                </span>
              )}
              {expense.comment_count > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                  <MessageSquare className="h-3 w-3" aria-hidden="true" />
                  <span>{expense.comment_count}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="font-display text-base font-bold tabular-nums text-[var(--text-primary)]">
            {formatINR(expense.amount_paise)}
          </span>
          <BalanceLabel
            paise={expense.your_net_paise}
            positivePrefix="You lent"
            negativePrefix="You borrowed"
            zeroLabel={
              expense.your_paid_paise === 0 && expense.your_owed_paise === 0
                ? 'Not involved'
                : 'Settled'
            }
            className="text-xs"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
        <Link
          to={`/expenses/${expense.id}`}
          className="theme-focus inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] px-2 text-xs font-semibold text-[var(--positive-fg)] hover:underline"
        >
          View details &amp; comments
        </Link>

        {canMutate && (onEdit || onDelete) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {onEdit && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Edit3 className="h-3.5 w-3.5" aria-hidden="true" />}
                aria-label={`Edit ${expense.description}`}
                onClick={() => onEdit(expense)}
              >
                Edit
              </Button>
            )}
            {onDelete && (
              <Button
                variant="ghost"
                size="sm"
                loading={deletingId === expense.id}
                leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                aria-label={`Delete ${expense.description}`}
                onClick={() => onDelete(expense)}
              >
                Delete
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
