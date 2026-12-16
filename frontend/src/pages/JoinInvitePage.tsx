import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Link2, Users } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { Button, Card, Input, SkeletonCard, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { joinInvite, previewInvite } from '../lib/api';
import { formatISTDateTime } from '../lib/format';
import { getGroupTypeMeta } from '../lib/groupTypes';
import {
  extractInviteCode,
  joinCodeSchema,
  type JoinCodeValues,
} from '../lib/validation';

export function JoinInvitePage() {
  const { code: rawCode } = useParams<{ code: string }>();
  const { accessToken } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const normalizedCode = rawCode ? extractInviteCode(rawCode) : '';

  const lookupForm = useForm<JoinCodeValues>({
    resolver: zodResolver(joinCodeSchema),
    defaultValues: { codeInput: '' },
  });

  const previewQuery = useQuery({
    queryKey: ['invite', normalizedCode],
    queryFn: () => {
      if (!accessToken) throw new Error('Not authenticated');
      return previewInvite(accessToken, normalizedCode);
    },
    enabled: Boolean(accessToken && normalizedCode),
    retry: false,
  });

  const joinMutation = useMutation({
    mutationFn: () => {
      if (!accessToken || !normalizedCode) throw new Error('Invalid invite request.');
      return joinInvite(accessToken, normalizedCode);
    },
    onSuccess: async (group) => {
      await queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.setQueryData(['group', group.id], group);
      showToast({ message: `Joined "${group.name}"!`, tone: 'success' });
      navigate(`/groups/${group.id}`, { replace: true });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to join group.',
        tone: 'danger',
      });
    },
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-lg space-y-5">
        <Link
          to="/groups"
          className="theme-focus inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Groups</span>
        </Link>

        {!normalizedCode ? (
          <Card padding="lg" className="space-y-4">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold">Join a SplitIt group</h1>
              <p className="text-sm text-[var(--text-muted)]">
                Enter an invite code or paste the invite link shared by your group admin.
              </p>
            </div>
            <form
              onSubmit={lookupForm.handleSubmit((vals) => {
                navigate(
                  `/join/${encodeURIComponent(extractInviteCode(vals.codeInput))}`
                );
              })}
              className="space-y-4"
              noValidate
            >
              <Input
                label="Invite code or link"
                placeholder="SPL-XXXX-YYYY"
                error={lookupForm.formState.errors.codeInput?.message}
                {...lookupForm.register('codeInput')}
              />
              <Button type="submit" variant="primary" size="lg" className="w-full">
                Look up invite
              </Button>
            </form>
          </Card>
        ) : previewQuery.isLoading ? (
          <Card padding="lg" className="space-y-3">
            <p className="text-sm font-medium text-[var(--text-muted)]">
              Checking invite {normalizedCode}…
            </p>
            <SkeletonCard />
          </Card>
        ) : previewQuery.error ? (
          <Card padding="lg" className="space-y-4 border-[var(--negative-fg)]/40">
            <h1 className="font-display text-2xl font-bold text-[var(--negative-fg)]">
              Invite unavailable
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              {previewQuery.error instanceof Error
                ? previewQuery.error.message
                : 'This invite code could not be found.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => void previewQuery.refetch()}>
                Try again
              </Button>
              <Button variant="secondary" onClick={() => navigate('/join')}>
                Try another code
              </Button>
              <Link
                to="/groups"
                className="theme-focus inline-flex min-h-[44px] items-center px-3 text-sm font-semibold text-[var(--positive-fg)] underline"
              >
                Go to Groups
              </Link>
            </div>
          </Card>
        ) : (
          previewQuery.data && (
            <Card variant="hero" padding="lg" className="space-y-5">
              {(() => {
                const inv = previewQuery.data;
                const meta = getGroupTypeMeta(inv.group_type);
                const TypeIcon = meta.Icon;
                const isActive = inv.status === 'active';

                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        style={meta.badgeStyle}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                      >
                        <TypeIcon className="h-3 w-3" aria-hidden="true" />
                        <span>{meta.label}</span>
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isActive
                            ? 'bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]'
                            : 'bg-[var(--negative-soft-bg)] text-[var(--negative-soft-fg)]'
                        }`}
                      >
                        {inv.status === 'active'
                          ? 'Active invite'
                          : inv.status === 'expired'
                            ? 'Expired'
                            : inv.status === 'revoked'
                              ? 'Revoked'
                              : 'Group archived'}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h1 className="font-display text-2xl font-bold text-[var(--text-hero)]">
                        {inv.group_name}
                      </h1>
                      <p className="flex items-center gap-1.5 text-sm text-[var(--text-hero-muted)]">
                        <Users className="h-4 w-4" aria-hidden="true" />
                        <span>
                          Invited by {inv.created_by_name} · {inv.member_count}{' '}
                          {inv.member_count === 1 ? 'member' : 'members'}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 text-xs text-[var(--text-hero-muted)]">
                        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Code <strong className="font-mono">{inv.code}</strong> · Expires{' '}
                          {formatISTDateTime(inv.expires_at)}
                        </span>
                      </p>
                    </div>

                    {inv.is_already_member ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 rounded-[var(--radius-control)] bg-[var(--positive-soft-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--positive-soft-fg)]">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>You are already a member of this group.</span>
                        </div>
                        <Button
                          variant="primary"
                          size="lg"
                          className="w-full"
                          onClick={() => navigate(`/groups/${inv.group_id}`)}
                        >
                          Open group
                        </Button>
                      </div>
                    ) : isActive ? (
                      <Button
                        variant="primary"
                        size="lg"
                        className="w-full"
                        loading={joinMutation.isPending}
                        onClick={() => joinMutation.mutate()}
                      >
                        Accept invite &amp; join group
                      </Button>
                    ) : (
                      <div
                        role="alert"
                        className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-3 text-xs font-semibold text-[var(--negative-soft-fg)]"
                      >
                        This invite is {inv.status} and cannot be used to join right now.
                        Ask a group admin for a fresh invite link.
                      </div>
                    )}
                  </>
                );
              })()}
            </Card>
          )
        )}
      </div>
    </AppShell>
  );
}
