import {
  Car,
  Coffee,
  Film,
  HeartPulse,
  Home,
  ReceiptIndianRupee,
  ShoppingBag,
  ShoppingBasket,
  Utensils,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ExpenseCategoryDto } from './api';

export interface ExpenseCategoryMeta {
  value: ExpenseCategoryDto;
  label: string;
  Icon: LucideIcon;
  badgeStyle: {
    backgroundColor: string;
    color: string;
  };
}

export const EXPENSE_CATEGORIES: readonly ExpenseCategoryMeta[] = [
  {
    value: 'food',
    label: 'Food & Drinks',
    Icon: Utensils,
    badgeStyle: {
      backgroundColor: 'var(--amber-soft-bg)',
      color: 'var(--amber-soft-fg)',
    },
  },
  {
    value: 'groceries',
    label: 'Groceries',
    Icon: ShoppingBasket,
    badgeStyle: {
      backgroundColor: 'var(--positive-soft-bg)',
      color: 'var(--positive-soft-fg)',
    },
  },
  {
    value: 'travel',
    label: 'Travel & Cab',
    Icon: Car,
    badgeStyle: {
      backgroundColor: 'var(--sky-soft-bg)',
      color: 'var(--sky-soft-fg)',
    },
  },
  {
    value: 'stay',
    label: 'Stay & Rent',
    Icon: Home,
    badgeStyle: {
      backgroundColor: 'var(--violet-soft-bg)',
      color: 'var(--violet-soft-fg)',
    },
  },
  {
    value: 'utilities',
    label: 'Bills & Wi-Fi',
    Icon: Zap,
    badgeStyle: {
      backgroundColor: 'var(--sky-soft-bg)',
      color: 'var(--sky-soft-fg)',
    },
  },
  {
    value: 'mess',
    label: 'Mess & Tiffin',
    Icon: Coffee,
    badgeStyle: {
      backgroundColor: 'var(--amber-soft-bg)',
      color: 'var(--amber-soft-fg)',
    },
  },
  {
    value: 'entertainment',
    label: 'Movies & Fun',
    Icon: Film,
    badgeStyle: {
      backgroundColor: 'var(--violet-soft-bg)',
      color: 'var(--violet-soft-fg)',
    },
  },
  {
    value: 'shopping',
    label: 'Shopping',
    Icon: ShoppingBag,
    badgeStyle: {
      backgroundColor: 'var(--negative-soft-bg)',
      color: 'var(--negative-soft-fg)',
    },
  },
  {
    value: 'health',
    label: 'Health',
    Icon: HeartPulse,
    badgeStyle: {
      backgroundColor: 'var(--positive-soft-bg)',
      color: 'var(--positive-soft-fg)',
    },
  },
  {
    value: 'other',
    label: 'Other',
    Icon: ReceiptIndianRupee,
    badgeStyle: {
      backgroundColor: 'var(--bg-raised)',
      color: 'var(--text-primary)',
    },
  },
] as const;

const CATEGORY_MAP: Record<ExpenseCategoryDto, ExpenseCategoryMeta> = Object.fromEntries(
  EXPENSE_CATEGORIES.map((item) => [item.value, item])
) as Record<ExpenseCategoryDto, ExpenseCategoryMeta>;

export function getExpenseCategoryMeta(
  category: ExpenseCategoryDto
): ExpenseCategoryMeta {
  return CATEGORY_MAP[category] ?? CATEGORY_MAP.other;
}
