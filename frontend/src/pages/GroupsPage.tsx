import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Archive, ArrowRight, Link2, Plus, Search, Users } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { BalanceLabel } from '../components/groups/BalanceLabel';
import { CreateGroupSheet } from '../components/groups/CreateGroupSheet';
import { AppShell } from '../components/layout/AppShell';
import { AvatarStack, Button, Card, Input, Sheet, SkeletonCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { fetchGroups } from '../lib/api';
import { formatINR } from '../lib/format';
import { getGroupTypeMeta } from '../lib/groupTypes';
import {
  extractInviteCode,
  joinCodeSchema,
  type JoinCodeValues,
} from '../lib/validation';

export function GroupsPage() {
  const { accessToken } = useAuth();
  const navigate = useNavigate();

  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  const groupsQuery = useQuery({
    queryKey: ['groups', includeArchived],
    queryFn: () => {
      if (!accessToken) throw new Error('Not authenticated');
      return fetchGroups(accessToken, includeArchived);
    },
    enabled: Boolean(accessToken),
  });

  const joinForm = useForm<JoinCodeValues>({
    resolver: zodResolver(joinCodeSchema),
    defaultValues: { codeInput: '' },
  });

  const filteredGroups = useMemo(() => {
    const list = groupsQuery.data?.groups ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      (g) =>
        g.name.toLowerCase().includes(term) || g.group_type.toLowerCase().includes(term)
    );
  }, [groupsQuery.data?.groups, search]);

  function onSubmitJoinCode(values: JoinCodeValues) {
    const code = extractInviteCode(values.codeInput);
    setJoinOpen(false);
    joinForm.reset();
    navigate(`/join/${encodeURIComponent(code)}`);
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold sm:text-3xl">Groups</h1>
            <p className="text-sm text-[var(--text-muted)]">
              Manage hostel rooms, trips, mess clubs, invite links &amp; member roles.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              leftIcon={<Link2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setJoinOpen(true)}
            >
              Join with code
            </Button>
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setCreateOpen(true)}
            >
              New group
            </Button>
          </div>
        </div>

        {groupsQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : groupsQuery.error ? (
          <Card padding="lg" className="space-y-3 border-[var(--negative-fg)]/40">
            <h2 className="font-display text-lg font-bold text-[var(--negative-fg)]">
              Could not load your groups
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              {groupsQuery.error instanceof Error
                ? groupsQuery.error.message
                : 'Unexpected error'}
            </p>
            <Button variant="secondary" onClick={() => void groupsQuery.refetch()}>
              Retry
            </Button>
          </Card>
        ) : (
          groupsQuery.data && (
            <>
              <Card variant="hero" padding="lg">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[var(--text-hero-muted)]">
                      Net across {groupsQuery.data.active_groups_count} active{' '}
                      {groupsQuery.data.active_groups_count === 1 ? 'group' : 'groups'}
                    </p>
                    <BalanceLabel
                      paise={groupsQuery.data.total_net_paise}
                      className="text-2xl sm:text-3xl"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs">
                    <div className="rounded-[var(--radius-control)] border border-[var(--hero-subcard-border)] bg-[var(--hero-subcard-bg)] px-3.5 py-2">
                      <span className="block text-[11px] text-[var(--text-hero-muted)]">
                        Owed to you
                      </span>
                      <span className="font-display font-bold tabular-nums text-[var(--positive-fg)]">
                        {formatINR(groupsQuery.data.you_are_owed_paise)}
                      </span>
                    </div>
                    <div className="rounded-[var(--radius-control)] border border-[var(--hero-subcard-border)] bg-[var(--hero-subcard-bg)] px-3.5 py-2">
                      <span className="block text-[11px] text-[var(--text-hero-muted)]">
                        You owe
                      </span>
                      <span className="font-display font-bold tabular-nums text-[var(--negative-fg)]">
                        {formatINR(groupsQuery.data.you_owe_paise)}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0 flex-1 sm:max-w-sm">
                  <Input
                    label="Filter groups"
                    placeholder="Search by group name or type..."
                    leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <Button
                  variant={includeArchived ? 'primary' : 'secondary'}
                  size="md"
                  aria-pressed={includeArchived}
                  leftIcon={<Archive className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setIncludeArchived((prev) => !prev)}
                >
                  {includeArchived
                    ? `Showing archived (${groupsQuery.data.archived_groups_count})`
                    : `Show archived (${groupsQuery.data.archived_groups_count})`}
                </Button>
              </div>

              {filteredGroups.length === 0 ? (
                <Card padding="lg" className="space-y-3 text-center">
                  <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-raised)] text-[var(--text-muted)]">
                    <Users className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h2 className="font-display text-lg font-bold">
                    {search.trim() ? 'No matching groups' : 'No groups here yet'}
                  </h2>
                  <p className="mx-auto max-w-md text-sm text-[var(--text-muted)]">
                    {search.trim()
                      ? 'Clear your search query or include archived groups.'
                      : 'Create a group for your hostel room, Goa trip, or mess club — or join with an invite code.'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <Button variant="primary" onClick={() => setCreateOpen(true)}>
                      Create group
                    </Button>
                    <Button variant="secondary" onClick={() => setJoinOpen(true)}>
                      Join invite code
                    </Button>
                  </div>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {filteredGroups.map((group) => {
                    const meta = getGroupTypeMeta(group.group_type);
                    const TypeIcon = meta.Icon;
                    return (
                      <Link
                        key={group.id}
                        to={`/groups/${group.id}`}
                        className="theme-focus block rounded-[var(--radius-card)]"
                      >
                        <Card
                          padding="md"
                          className="h-full space-y-4 transition-colors hover:border-[var(--border-strong)]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                style={meta.badgeStyle}
                                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                              >
                                <TypeIcon className="h-3 w-3" aria-hidden="true" />
                                <span>{meta.label}</span>
                              </span>
                              <span className="rounded-full bg-[var(--bg-raised)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                                {group.my_role === 'admin' ? 'Admin' : 'Member'}
                              </span>
                              {group.archived_at && (
                                <span className="rounded-full bg-[var(--amber-soft-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--amber-soft-fg)]">
                                  Archived
                                </span>
                              )}
                            </div>
                            <AvatarStack
                              names={group.preview_members.map((m) => m.full_name)}
                            />
                          </div>

                          <div className="space-y-1">
                            <h2 className="truncate font-display text-lg font-bold text-[var(--text-primary)]">
                              {group.name}
                            </h2>
                            <p className="text-xs text-[var(--text-muted)]">
                              {group.member_count}{' '}
                              {group.member_count === 1 ? 'member' : 'members'} · Total
                              spend {formatINR(group.total_spend_paise)}
                            </p>
                          </div>

                          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-sm">
                            <BalanceLabel paise={group.my_net_paise} />
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
                              <span>Manage</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </div>
                        </Card>
                      </Link>
                    );
                  })}
                </div>
              )}
            </>
          )
        )}
      </div>

      <CreateGroupSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(group) => navigate(`/groups/${group.id}`)}
      />

      <Sheet
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title="Join with invite code or link"
        subtitle="Paste a shareable /join link or code like SPL-XXXX-YYYY."
      >
        <form
          onSubmit={joinForm.handleSubmit(onSubmitJoinCode)}
          className="space-y-4"
          noValidate
        >
          <Input
            label="Invite code or link"
            placeholder="SPL-ABCD-1234 or https://.../join/SPL-ABCD-1234"
            error={joinForm.formState.errors.codeInput?.message}
            {...joinForm.register('codeInput')}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setJoinOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Preview invite
            </Button>
          </div>
        </form>
      </Sheet>
    </AppShell>
  );
}
