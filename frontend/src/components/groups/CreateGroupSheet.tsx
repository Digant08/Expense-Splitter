import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useAuth } from '../../context/AuthContext';
import { createGroup, type GroupDetailDto } from '../../lib/api';
import { GROUP_TYPE_LIST, type GroupTypeValue } from '../../lib/groupTypes';
import { groupFormSchema, type GroupFormValues } from '../../lib/validation';
import { Button, Input, Sheet, useToast } from '../ui';

export interface CreateGroupSheetProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (group: GroupDetailDto) => void;
}

export function CreateGroupSheet({ open, onClose, onCreated }: CreateGroupSheetProps) {
  const { accessToken } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<GroupFormValues>({
    resolver: zodResolver(groupFormSchema),
    defaultValues: {
      name: '',
      groupType: 'trip',
      simplifyDebts: true,
    },
  });

  const selectedType = useWatch({ control: form.control, name: 'groupType' });
  const simplifyDebts = useWatch({ control: form.control, name: 'simplifyDebts' });

  function handleClose() {
    setServerError(null);
    form.reset({ name: '', groupType: 'trip', simplifyDebts: true });
    onClose();
  }

  const createMutation = useMutation({
    mutationFn: (values: GroupFormValues) => {
      if (!accessToken) throw new Error('Log in before creating a group.');
      return createGroup(accessToken, {
        name: values.name.trim(),
        group_type: values.groupType,
        simplify_debts: values.simplifyDebts,
      });
    },
    onSuccess: async (group) => {
      await queryClient.invalidateQueries({ queryKey: ['groups'] });
      showToast({ message: `Created "${group.name}"`, tone: 'success' });
      handleClose();
      onCreated?.(group);
    },
    onError: (err) => {
      setServerError(err instanceof Error ? err.message : 'Unable to create group.');
    },
  });

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      title="Create a new group"
      subtitle="Shared balances and splits stay exact in ₹ paise."
    >
      <form
        onSubmit={form.handleSubmit((values) => {
          setServerError(null);
          createMutation.mutate(values);
        })}
        className="space-y-4"
        noValidate
      >
        {serverError && (
          <div
            role="alert"
            className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--negative-soft-fg)]"
          >
            {serverError}
          </div>
        )}

        <Input
          label="Group name"
          placeholder="Goa Sem-Break '26 or Hostel C-304"
          error={form.formState.errors.name?.message}
          {...form.register('name')}
        />

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[var(--text-muted)]">
            Group type
          </span>
          <div
            role="radiogroup"
            aria-label="Group type"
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
                    form.setValue('groupType', value as GroupTypeValue, {
                      shouldValidate: true,
                    })
                  }
                  className={`theme-focus flex min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold transition-colors ${
                    checked
                      ? 'border-[var(--accent-ring)] bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-raised)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </span>
                  {checked && (
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3.5 py-2.5">
          <div>
            <span className="block text-xs font-bold text-[var(--text-primary)]">
              Simplify group debts
            </span>
            <span className="block text-[11px] text-[var(--text-muted)]">
              Minimize settle-up transfers between members.
            </span>
          </div>
          <input
            type="checkbox"
            checked={simplifyDebts}
            onChange={(e) => form.setValue('simplifyDebts', e.target.checked)}
            className="theme-focus h-5 w-5 rounded accent-[var(--positive-fg)]"
          />
        </label>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={createMutation.isPending}>
            Create group
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
