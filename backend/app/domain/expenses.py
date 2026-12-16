"""Domain helpers for expenses, splits, receipts, cursor pagination & sync."""

from __future__ import annotations

import base64
import json
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError
from app.core.money import (
    split_equal,
    split_percentage,
    split_shares,
    validate_exact_amounts,
)
from app.db.models import (
    ExpensePayer,
    ExpenseSplit,
    Friendship,
    Group,
    GroupMember,
)

ExpenseCategory = Literal[
    "food",
    "groceries",
    "travel",
    "stay",
    "utilities",
    "entertainment",
    "shopping",
    "mess",
    "health",
    "other",
]
SplitType = Literal["equal", "exact", "percentage", "shares"]

EXPENSE_CATEGORIES: tuple[ExpenseCategory, ...] = (
    "food",
    "groceries",
    "travel",
    "stay",
    "utilities",
    "entertainment",
    "shopping",
    "mess",
    "health",
    "other",
)

IST_TZ = ZoneInfo("Asia/Kolkata")


@dataclass(frozen=True, slots=True)
class PayerAllocation:
    """Validated integer-paise contribution by one payer."""

    user_id: UUID
    amount_paise: int


@dataclass(frozen=True, slots=True)
class SplitAllocation:
    """Validated integer-paise split obligation with optional % bp or share count."""

    user_id: UUID
    amount_paise: int
    percentage_bp: int | None
    shares: int | None


@dataclass(frozen=True, slots=True)
class SplitInputItem:
    """Normalized per-user split request item before paise calculation."""

    user_id: UUID
    amount_paise: int | None = None
    percentage_bp: int | None = None
    shares: int | None = None


def as_utc(dt: datetime) -> datetime:
    """Normalize SQLite naive datetimes or aware timestamps to UTC."""
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def ist_day_bounds_utc(
    date_from: date | None,
    date_to: date | None,
) -> tuple[datetime | None, datetime | None]:
    """Convert inclusive IST calendar dates into [start_utc, end_utc_exclusive)."""
    start_utc: datetime | None = None
    end_utc: datetime | None = None
    if date_from is not None:
        start_ist = datetime.combine(date_from, time.min, tzinfo=IST_TZ)
        start_utc = start_ist.astimezone(UTC)
    if date_to is not None:
        next_day_ist = datetime.combine(
            date_to + timedelta(days=1), time.min, tzinfo=IST_TZ
        )
        end_utc = next_day_ist.astimezone(UTC)
    return start_utc, end_utc


def encode_time_id_cursor(timestamp: datetime, row_id: UUID) -> str:
    """Encode a deterministic descending (timestamp, id) pagination cursor."""
    payload = json.dumps(
        {"t": as_utc(timestamp).isoformat(), "id": str(row_id)},
        separators=(",", ":"),
    ).encode("utf-8")
    return base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")


def decode_time_id_cursor(cursor: str) -> tuple[datetime, UUID]:
    """Decode and validate an opaque base64 keyset cursor."""
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        raw = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        ts = datetime.fromisoformat(raw["t"])
        uid = UUID(raw["id"])
        return as_utc(ts), uid
    except Exception as exc:
        raise ApiError(400, "invalid_cursor", "Invalid pagination cursor.") from exc


def resolve_payers(
    total_paise: int,
    payers: Sequence[tuple[UUID, int]],
) -> list[PayerAllocation]:
    """Validate unique positive payers whose contributions sum strictly to total_paise."""
    if total_paise <= 0:
        raise ApiError(422, "invalid_amount", "Expense amount must exceed ₹0.00.")
    if not payers:
        raise ApiError(422, "missing_payers", "At least one payer is required.")

    seen: set[UUID] = set()
    resolved: list[PayerAllocation] = []
    running = 0
    for uid, amt in payers:
        if uid in seen:
            raise ApiError(422, "duplicate_payer", "Each payer may appear only once.")
        if amt <= 0:
            raise ApiError(
                422, "invalid_payer_amount", "Each payer amount must exceed ₹0.00."
            )
        seen.add(uid)
        running += amt
        resolved.append(PayerAllocation(user_id=uid, amount_paise=amt))

    if running != total_paise:
        raise ApiError(
            422,
            "payer_sum_mismatch",
            "Sum of payer amounts must match total expense amount.",
            details={"expected_paise": total_paise, "actual_paise": running},
        )
    return resolved


def resolve_splits(
    total_paise: int,
    split_type: SplitType,
    items: Sequence[SplitInputItem],
) -> list[SplitAllocation]:
    """Compute exact integer-paise splits delegating to largest-remainder money math."""
    if not items:
        raise ApiError(
            422, "missing_splits", "At least one split participant is required."
        )

    user_ids: list[str] = []
    uuid_by_str: dict[str, UUID] = {}
    for item in items:
        uid_str = str(item.user_id)
        if uid_str in uuid_by_str:
            raise ApiError(
                422, "duplicate_participant", "Each participant may appear only once."
            )
        uuid_by_str[uid_str] = item.user_id
        user_ids.append(uid_str)

    if split_type == "equal":
        allocated = split_equal(total_paise, user_ids)
        return [
            SplitAllocation(
                user_id=uuid_by_str[uid_str],
                amount_paise=paise,
                percentage_bp=None,
                shares=None,
            )
            for uid_str, paise in allocated.items()
        ]

    if split_type == "exact":
        exact_map: dict[str, int] = {}
        for item in items:
            if item.amount_paise is None or item.amount_paise <= 0:
                raise ApiError(
                    422,
                    "invalid_split_amount",
                    "Exact split requires positive paise per participant.",
                )
            exact_map[str(item.user_id)] = item.amount_paise
        try:
            validated = validate_exact_amounts(total_paise, exact_map)
        except ValueError as exc:
            raise ApiError(422, "split_sum_mismatch", str(exc)) from exc
        return [
            SplitAllocation(
                user_id=uuid_by_str[uid_str],
                amount_paise=paise,
                percentage_bp=None,
                shares=None,
            )
            for uid_str, paise in validated.items()
        ]

    if split_type == "percentage":
        bp_map: dict[str, int] = {}
        for item in items:
            if item.percentage_bp is None or item.percentage_bp <= 0:
                raise ApiError(
                    422,
                    "invalid_split_percentage",
                    "Each selected percentage split must be greater than 0%.",
                )
            bp_map[str(item.user_id)] = item.percentage_bp
        try:
            allocated = split_percentage(total_paise, bp_map)
        except ValueError as exc:
            raise ApiError(422, "percentage_sum_mismatch", str(exc)) from exc
        return [
            SplitAllocation(
                user_id=uuid_by_str[uid_str],
                amount_paise=paise,
                percentage_bp=bp_map[uid_str],
                shares=None,
            )
            for uid_str, paise in allocated.items()
        ]

    shares_map: dict[str, int] = {}
    for item in items:
        if item.shares is None or item.shares <= 0:
            raise ApiError(
                422,
                "invalid_split_shares",
                "Each selected participant must have at least 1 share.",
            )
        shares_map[str(item.user_id)] = item.shares
    try:
        allocated = split_shares(total_paise, shares_map)
    except ValueError as exc:
        raise ApiError(422, "invalid_split_shares", str(exc)) from exc
    return [
        SplitAllocation(
            user_id=uuid_by_str[uid_str],
            amount_paise=paise,
            percentage_bp=None,
            shares=shares_map[uid_str],
        )
        for uid_str, paise in allocated.items()
    ]


async def authorize_expense_scope(
    db: AsyncSession,
    *,
    caller_id: UUID,
    group_id: UUID | None,
    participant_ids: set[UUID],
) -> Group | None:
    """Validate group membership or strict 1:1 accepted friendship scope."""
    all_users = participant_ids | {caller_id}
    if group_id is not None:
        group = await db.scalar(
            select(Group).where(Group.id == group_id, Group.deleted_at.is_(None))
        )
        if group is None:
            raise ApiError(404, "group_not_found", "Group not found.")
        if group.archived_at is not None:
            raise ApiError(
                400,
                "group_archived",
                "This group is archived. Unarchive it before changing expenses.",
            )
        active_members = set(
            (
                await db.scalars(
                    select(GroupMember.user_id).where(
                        GroupMember.group_id == group_id,
                        GroupMember.deleted_at.is_(None),
                        GroupMember.user_id.in_(all_users),
                    )
                )
            ).all()
        )
        if caller_id not in active_members:
            raise ApiError(
                403, "forbidden", "Only active group members can manage group expenses."
            )
        missing = all_users - active_members
        if missing:
            raise ApiError(
                400,
                "invalid_group_participant",
                "All expense payers and split participants must belong to this group.",
            )
        return group

    others = all_users - {caller_id}
    if len(others) != 1:
        raise ApiError(
            422,
            "invalid_direct_expense",
            "Direct expenses must involve you and one accepted friend.",
        )
    peer_id = next(iter(others))
    friendship = await db.scalar(
        select(Friendship).where(
            Friendship.deleted_at.is_(None),
            Friendship.status == "accepted",
            or_(
                and_(
                    Friendship.requester_id == caller_id,
                    Friendship.addressee_id == peer_id,
                ),
                and_(
                    Friendship.requester_id == peer_id,
                    Friendship.addressee_id == caller_id,
                ),
            ),
        )
    )
    if friendship is None:
        raise ApiError(
            403,
            "not_friends",
            "Direct expenses outside groups require an accepted friendship.",
        )
    return None


async def reconcile_expense_payers(
    db: AsyncSession,
    *,
    expense_id: UUID,
    payers: Sequence[PayerAllocation],
    now: datetime,
) -> None:
    """Update, reactivate, soft-delete, or insert payer rows without conflicts."""
    existing_rows = (
        await db.scalars(
            select(ExpensePayer).where(ExpensePayer.expense_id == expense_id)
        )
    ).all()
    by_user = {row.user_id: row for row in existing_rows}
    target_by_user = {p.user_id: p for p in payers}

    for uid, row in by_user.items():
        if uid in target_by_user:
            row.amount_paise = target_by_user[uid].amount_paise
            row.deleted_at = None
        elif row.deleted_at is None:
            row.deleted_at = now

    for uid, item in target_by_user.items():
        if uid not in by_user:
            db.add(
                ExpensePayer(
                    expense_id=expense_id,
                    user_id=uid,
                    amount_paise=item.amount_paise,
                )
            )


async def reconcile_expense_splits(
    db: AsyncSession,
    *,
    expense_id: UUID,
    splits: Sequence[SplitAllocation],
    now: datetime,
) -> None:
    """Update, reactivate, soft-delete, or insert split rows without conflicts."""
    existing_rows = (
        await db.scalars(
            select(ExpenseSplit).where(ExpenseSplit.expense_id == expense_id)
        )
    ).all()
    by_user = {row.user_id: row for row in existing_rows}
    target_by_user = {s.user_id: s for s in splits}

    for uid, row in by_user.items():
        if uid in target_by_user:
            target = target_by_user[uid]
            row.amount_paise = target.amount_paise
            row.percentage_bp = target.percentage_bp
            row.shares = target.shares
            row.deleted_at = None
        elif row.deleted_at is None:
            row.deleted_at = now

    for uid, item in target_by_user.items():
        if uid not in by_user:
            db.add(
                ExpenseSplit(
                    expense_id=expense_id,
                    user_id=uid,
                    amount_paise=item.amount_paise,
                    percentage_bp=item.percentage_bp,
                    shares=item.shares,
                )
            )
