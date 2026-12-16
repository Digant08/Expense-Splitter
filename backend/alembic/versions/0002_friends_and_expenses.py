"""add friendships, expenses, payers, splits, and comments tables

Revision ID: 0002_friends_and_expenses
Revises: 0001_initial_schema
Create Date: 2026-12-09 00:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_friends_and_expenses"
down_revision: str | Sequence[str] | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "friendships",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "requester_id",
            sa.Uuid(),
            sa.ForeignKey("profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "addressee_id",
            sa.Uuid(),
            sa.ForeignKey("profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'blocked')",
            name="ck_friendships_status",
        ),
        sa.CheckConstraint(
            "requester_id <> addressee_id", name="ck_friendships_distinct"
        ),
        sa.UniqueConstraint("requester_id", "addressee_id", name="uq_friendships_pair"),
    )
    op.create_index("idx_friendships_requester_id", "friendships", ["requester_id"])
    op.create_index("idx_friendships_addressee_id", "friendships", ["addressee_id"])

    op.create_table(
        "expenses",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "group_id",
            sa.Uuid(),
            sa.ForeignKey("groups.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column(
            "created_by",
            sa.Uuid(),
            sa.ForeignKey("profiles.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("description", sa.String(length=200), nullable=False),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("split_type", sa.String(length=20), nullable=False),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("receipt_path", sa.Text(), nullable=True),
        sa.Column("idempotency_key", sa.String(length=128), nullable=True, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("amount_paise > 0", name="ck_expenses_amount_positive"),
        sa.CheckConstraint(
            "split_type IN ('equal', 'exact', 'percentage', 'shares')",
            name="ck_expenses_split_type",
        ),
    )
    op.create_index("idx_expenses_group_date", "expenses", ["group_id", "occurred_at"])
    op.create_index("idx_expenses_created_by", "expenses", ["created_by"])

    op.create_table(
        "expense_payers",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "expense_id",
            sa.Uuid(),
            sa.ForeignKey("expenses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("profiles.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("amount_paise > 0", name="ck_expense_payers_positive"),
        sa.UniqueConstraint("expense_id", "user_id", name="uq_expense_payers_pair"),
    )
    op.create_index("idx_expense_payers_expense_id", "expense_payers", ["expense_id"])
    op.create_index("idx_expense_payers_user_id", "expense_payers", ["user_id"])

    op.create_table(
        "expense_splits",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "expense_id",
            sa.Uuid(),
            sa.ForeignKey("expenses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("profiles.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.Column("percentage_bp", sa.Integer(), nullable=True),
        sa.Column("shares", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("amount_paise > 0", name="ck_expense_splits_positive"),
        sa.CheckConstraint(
            "percentage_bp IS NULL OR percentage_bp > 0",
            name="ck_expense_splits_bp_positive",
        ),
        sa.CheckConstraint(
            "shares IS NULL OR shares > 0",
            name="ck_expense_splits_shares_positive",
        ),
        sa.UniqueConstraint("expense_id", "user_id", name="uq_expense_splits_pair"),
    )
    op.create_index("idx_expense_splits_expense_id", "expense_splits", ["expense_id"])
    op.create_index("idx_expense_splits_user_id", "expense_splits", ["user_id"])

    op.create_table(
        "comments",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "expense_id",
            sa.Uuid(),
            sa.ForeignKey("expenses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "author_id",
            sa.Uuid(),
            sa.ForeignKey("profiles.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("idx_comments_expense_id", "comments", ["expense_id"])
    op.create_index("idx_comments_author_id", "comments", ["author_id"])


def downgrade() -> None:
    op.drop_index("idx_comments_author_id", table_name="comments")
    op.drop_index("idx_comments_expense_id", table_name="comments")
    op.drop_table("comments")
    op.drop_index("idx_expense_splits_user_id", table_name="expense_splits")
    op.drop_index("idx_expense_splits_expense_id", table_name="expense_splits")
    op.drop_table("expense_splits")
    op.drop_index("idx_expense_payers_user_id", table_name="expense_payers")
    op.drop_index("idx_expense_payers_expense_id", table_name="expense_payers")
    op.drop_table("expense_payers")
    op.drop_index("idx_expenses_created_by", table_name="expenses")
    op.drop_index("idx_expenses_group_date", table_name="expenses")
    op.drop_table("expenses")
    op.drop_index("idx_friendships_addressee_id", table_name="friendships")
    op.drop_index("idx_friendships_requester_id", table_name="friendships")
    op.drop_table("friendships")
