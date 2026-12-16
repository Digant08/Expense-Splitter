import {
  BedDouble,
  Compass,
  Sparkles,
  Users,
  Utensils,
  type LucideIcon,
} from 'lucide-react';

export type GroupTypeValue = 'room' | 'trip' | 'mess' | 'club' | 'other';

export interface GroupTypeMeta {
  value: GroupTypeValue;
  label: string;
  description: string;
  Icon: LucideIcon;
  badgeStyle: {
    backgroundColor: string;
    color: string;
  };
}

export const GROUP_TYPE_LIST: readonly GroupTypeMeta[] = [
  {
    value: 'trip',
    label: 'Trip',
    description: 'Vacations, flights & stays',
    Icon: Compass,
    badgeStyle: {
      backgroundColor: 'var(--positive-soft-bg)',
      color: 'var(--positive-soft-fg)',
    },
  },
  {
    value: 'room',
    label: 'Room',
    description: 'Hostel room, flat & utilities',
    Icon: BedDouble,
    badgeStyle: {
      backgroundColor: 'var(--sky-soft-bg)',
      color: 'var(--sky-soft-fg)',
    },
  },
  {
    value: 'mess',
    label: 'Mess',
    description: 'Shared tiffins, kitchen & groceries',
    Icon: Utensils,
    badgeStyle: {
      backgroundColor: 'var(--amber-soft-bg)',
      color: 'var(--amber-soft-fg)',
    },
  },
  {
    value: 'club',
    label: 'Club',
    description: 'Campus clubs, fests & events',
    Icon: Users,
    badgeStyle: {
      backgroundColor: 'var(--violet-soft-bg)',
      color: 'var(--violet-soft-fg)',
    },
  },
  {
    value: 'other',
    label: 'Other',
    description: 'Projects & ad-hoc splits',
    Icon: Sparkles,
    badgeStyle: {
      backgroundColor: 'var(--bg-raised)',
      color: 'var(--text-primary)',
    },
  },
] as const;

export const GROUP_TYPE_META: Record<GroupTypeValue, GroupTypeMeta> = Object.fromEntries(
  GROUP_TYPE_LIST.map((item) => [item.value, item])
) as Record<GroupTypeValue, GroupTypeMeta>;

export function getGroupTypeMeta(value: string): GroupTypeMeta {
  return GROUP_TYPE_META[value as GroupTypeValue] ?? GROUP_TYPE_META.other;
}
