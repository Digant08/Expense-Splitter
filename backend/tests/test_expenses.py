import json
from collections.abc import AsyncGenerator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.auth import (
    JWKSProvider,
    SupabaseAdminGateway,
    get_jwks_provider,
    get_supabase_admin,
)
from app.core.config import Settings, get_settings
from app.core.money import format_inr
from app.core.rate_limit import reset_rate_limiters
from app.db.base import Base
from app.db.session import build_engine, get_db
from app.main import create_app


class _FakeJWKS(JWKSProvider):
    def __init__(self, jwk_dict: dict[str, Any]) -> None:
        super().__init__()
        self._jwk = jwk_dict

    async def get_signing_key(
        self,
        settings: Settings,
        kid: str | None,
        *,
        force_refresh: bool = False,
    ) -> Any:
        _ = (settings, force_refresh, kid)
        return jwt.PyJWK.from_dict(self._jwk).key


class _MemoryStorageAdmin(SupabaseAdminGateway):
    """In-memory Storage gateway capturing receipt uploads, signed URLs, and deletions."""

    def __init__(self, settings: Settings) -> None:
        super().__init__(settings)
        self.objects: dict[tuple[str, str], tuple[bytes, str]] = {}
        self.deleted: list[tuple[str, str]] = []

    async def upload_storage_object(
        self,
        *,
        bucket: str,
        object_path: str,
        payload: bytes,
        content_type: str,
        public: bool,
    ) -> str:
        self.objects[(bucket, object_path)] = (payload, content_type)
        if public:
            base = self._settings.SUPABASE_URL.rstrip("/")
            return f"{base}/storage/v1/object/public/{bucket}/{object_path}"
        return object_path

    async def delete_storage_object(self, *, bucket: str, object_path: str) -> None:
        self.deleted.append((bucket, object_path))
        self.objects.pop((bucket, object_path), None)

    async def create_signed_url(
        self,
        *,
        bucket: str,
        object_path: str,
        expires_in: int = 900,
    ) -> str:
        base = self._settings.SUPABASE_URL.rstrip("/")
        return (
            f"{base}/storage/v1/object/sign/{bucket}/{object_path}"
            f"?token=signed-{expires_in}"
        )


def _mint_token(
    private_key: ec.EllipticCurvePrivateKey,
    kid: str,
    *,
    sub: UUID,
    email: str,
    full_name: str,
) -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "iss": "https://mockproj.supabase.co/auth/v1",
            "aud": "authenticated",
            "sub": str(sub),
            "email": email,
            "role": "authenticated",
            "is_anonymous": False,
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=20)).timestamp()),
            "app_metadata": {"email_verified": True, "provider": "email"},
            "user_metadata": {"full_name": full_name},
        },
        private_key,
        algorithm="ES256",
        headers={"kid": kid},
    )


async def _make_test_env(
    tmp_path: Path,
) -> tuple[
    Any,
    ec.EllipticCurvePrivateKey,
    str,
    _MemoryStorageAdmin,
    Any,
]:
    reset_rate_limiters()
    private_key = ec.generate_private_key(ec.SECP256R1())
    jwk_dict = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(private_key.public_key()))
    kid = "expenses-key-1"
    jwk_dict["kid"] = kid

    settings = Settings(
        APP_ENV="test",
        DATABASE_URL=f"sqlite+aiosqlite:///{tmp_path / 'expenses.db'}",
        SUPABASE_URL="https://mockproj.supabase.co",
        SUPABASE_JWT_AUDIENCE="authenticated",
        SUPABASE_SERVICE_ROLE_KEY="test-service-role-key",
    )
    engine = build_engine(settings.DATABASE_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_maker = async_sessionmaker(
        bind=engine, class_=AsyncSession, expire_on_commit=False
    )

    async def override_get_db() -> AsyncGenerator[AsyncSession]:
        async with session_maker() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    fake_jwks = _FakeJWKS(jwk_dict)
    fake_admin = _MemoryStorageAdmin(settings)
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_jwks_provider] = lambda: fake_jwks
    app.dependency_overrides[get_supabase_admin] = lambda: fake_admin
    return app, private_key, kid, fake_admin, engine


def test_format_inr_indian_grouping() -> None:
    assert format_inr(0) == "₹0.00"
    assert format_inr(12345650) == "₹1,23,456.50"
    assert format_inr(-50000) == "-₹500.00"


def _auth_header(
    private_key: ec.EllipticCurvePrivateKey,
    kid: str,
    *,
    sub: UUID,
    email: str,
    full_name: str,
) -> dict[str, str]:
    token = _mint_token(private_key, kid, sub=sub, email=email, full_name=full_name)
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_group_expense_lifecycle_splits_multipayer_edit_undo_receipt_and_pagination(
    tmp_path: Path,
) -> None:
    app, pk, kid, fake_admin, engine = await _make_test_env(tmp_path)
    aarav_id, priya_id, vikram_id, outsider_id = uuid4(), uuid4(), uuid4(), uuid4()
    aarav_h = _auth_header(
        pk, kid, sub=aarav_id, email="aarav@iitr.ac.in", full_name="Aarav"
    )
    priya_h = _auth_header(
        pk, kid, sub=priya_id, email="priya@iitr.ac.in", full_name="Priya"
    )
    vikram_h = _auth_header(
        pk, kid, sub=vikram_id, email="vikram@iitr.ac.in", full_name="Vikram"
    )
    outsider_h = _auth_header(
        pk, kid, sub=outsider_id, email="out@iitr.ac.in", full_name="Outsider"
    )

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            for hdr in (aarav_h, priya_h, vikram_h, outsider_h):
                assert (await client.get("/api/v1/me", headers=hdr)).status_code == 200

            grp_res = await client.post(
                "/api/v1/groups",
                headers=aarav_h,
                json={"name": "Coorg Trip", "group_type": "trip"},
            )
            assert grp_res.status_code == 201
            group_id = grp_res.json()["id"]

            for email in ("priya@iitr.ac.in", "vikram@iitr.ac.in"):
                add_res = await client.post(
                    f"/api/v1/groups/{group_id}/members",
                    headers=aarav_h,
                    json={"email": email, "role": "member"},
                )
                assert add_res.status_code == 200

            # 1. Create Equal split with multi-payers & idempotency key
            idem_key = f"exp-{uuid4()}"
            equal_payload = {
                "group_id": group_id,
                "description": "Breakfast Cafe",
                "category": "food",
                "split_type": "equal",
                "amount_paise": 10000,
                "occurred_at": "2026-12-08T09:30:00Z",
                "notes": "Poha and masala chai",
                "payers": [
                    {"user_id": str(aarav_id), "amount_paise": 6000},
                    {"user_id": str(priya_id), "amount_paise": 4000},
                ],
                "splits": [
                    {"user_id": str(aarav_id)},
                    {"user_id": str(priya_id)},
                    {"user_id": str(vikram_id)},
                ],
            }
            c1 = await client.post(
                "/api/v1/expenses",
                headers={**aarav_h, "Idempotency-Key": idem_key},
                json=equal_payload,
            )
            assert c1.status_code == 201
            exp1 = c1.json()
            assert exp1["amount_paise"] == 10000
            assert sum(s["amount_paise"] for s in exp1["splits"]) == 10000
            assert sorted(s["amount_paise"] for s in exp1["splits"]) == [3333, 3333, 3334]

            c1_replay = await client.post(
                "/api/v1/expenses",
                headers={**aarav_h, "Idempotency-Key": idem_key},
                json=equal_payload,
            )
            assert c1_replay.status_code == 200
            assert c1_replay.json()["id"] == exp1["id"]

            assert (
                await client.get(f"/api/v1/expenses/{exp1['id']}", headers=outsider_h)
            ).status_code == 403

            bad_payer = await client.post(
                "/api/v1/expenses",
                headers=aarav_h,
                json={
                    **equal_payload,
                    "payers": [{"user_id": str(aarav_id), "amount_paise": 9000}],
                },
            )
            assert bad_payer.status_code == 422

            bad_pct = await client.post(
                "/api/v1/expenses",
                headers=aarav_h,
                json={
                    **equal_payload,
                    "split_type": "percentage",
                    "payers": [{"user_id": str(aarav_id), "amount_paise": 10000}],
                    "splits": [
                        {"user_id": str(aarav_id), "percentage_bp": 5000},
                        {"user_id": str(priya_id), "percentage_bp": 4000},
                    ],
                },
            )
            assert bad_pct.status_code == 422

            # 2. Exact, Percentage, and Shares expenses
            exact_res = await client.post(
                "/api/v1/expenses",
                headers=priya_h,
                json={
                    "group_id": group_id,
                    "description": "Cabin Booking",
                    "category": "stay",
                    "split_type": "exact",
                    "amount_paise": 15000,
                    "occurred_at": "2026-12-08T11:00:00Z",
                    "payers": [{"user_id": str(priya_id), "amount_paise": 15000}],
                    "splits": [
                        {"user_id": str(aarav_id), "amount_paise": 5000},
                        {"user_id": str(priya_id), "amount_paise": 5000},
                        {"user_id": str(vikram_id), "amount_paise": 5000},
                    ],
                },
            )
            assert exact_res.status_code == 201

            pct_res = await client.post(
                "/api/v1/expenses",
                headers=aarav_h,
                json={
                    "group_id": group_id,
                    "description": "Fuel Split",
                    "category": "travel",
                    "split_type": "percentage",
                    "amount_paise": 10000,
                    "occurred_at": "2026-12-08T14:00:00Z",
                    "payers": [{"user_id": str(aarav_id), "amount_paise": 10000}],
                    "splits": [
                        {"user_id": str(aarav_id), "percentage_bp": 5000},
                        {"user_id": str(priya_id), "percentage_bp": 3000},
                        {"user_id": str(vikram_id), "percentage_bp": 2000},
                    ],
                },
            )
            assert pct_res.status_code == 201
            pct_by_user = {
                s["user_id"]: s["amount_paise"] for s in pct_res.json()["splits"]
            }
            assert pct_by_user == {
                str(aarav_id): 5000,
                str(priya_id): 3000,
                str(vikram_id): 2000,
            }

            shares_res = await client.post(
                "/api/v1/expenses",
                headers=vikram_h,
                json={
                    "group_id": group_id,
                    "description": "Boating Tickets",
                    "category": "entertainment",
                    "split_type": "shares",
                    "amount_paise": 12000,
                    "occurred_at": "2026-12-09T06:00:00Z",
                    "payers": [{"user_id": str(vikram_id), "amount_paise": 12000}],
                    "splits": [
                        {"user_id": str(aarav_id), "shares": 3},
                        {"user_id": str(priya_id), "shares": 2},
                        {"user_id": str(vikram_id), "shares": 1},
                    ],
                },
            )
            assert shares_res.status_code == 201
            shares_id = shares_res.json()["id"]
            shares_by_user = {
                s["user_id"]: s["amount_paise"] for s in shares_res.json()["splits"]
            }
            assert shares_by_user == {
                str(aarav_id): 6000,
                str(priya_id): 4000,
                str(vikram_id): 2000,
            }

            # 3. Edit expense
            patch1 = await client.patch(
                f"/api/v1/expenses/{shares_id}",
                headers=aarav_h,
                json={
                    "description": "Boating Revised",
                    "split_type": "equal",
                    "amount_paise": 10000,
                    "payers": [{"user_id": str(vikram_id), "amount_paise": 10000}],
                    "splits": [
                        {"user_id": str(aarav_id)},
                        {"user_id": str(priya_id)},
                    ],
                },
            )
            assert patch1.status_code == 200
            assert len(patch1.json()["splits"]) == 2

            patch2 = await client.patch(
                f"/api/v1/expenses/{shares_id}",
                headers=aarav_h,
                json={
                    "split_type": "equal",
                    "amount_paise": 12000,
                    "payers": [{"user_id": str(vikram_id), "amount_paise": 12000}],
                    "splits": [
                        {"user_id": str(aarav_id)},
                        {"user_id": str(priya_id)},
                        {"user_id": str(vikram_id)},
                    ],
                },
            )
            assert patch2.status_code == 200
            assert len(patch2.json()["splits"]) == 3

            # 4. Receipt validation & signed URL lifecycle
            bad_type = await client.post(
                f"/api/v1/expenses/{shares_id}/receipt",
                headers=aarav_h,
                files={"file": ("evil.txt", b"not-an-image", "text/plain")},
            )
            assert bad_type.status_code == 400

            bad_magic = await client.post(
                f"/api/v1/expenses/{shares_id}/receipt",
                headers=aarav_h,
                files={"file": ("fake.png", b"NOTPNGDATA", "image/png")},
            )
            assert bad_magic.status_code == 400

            oversized = await client.post(
                f"/api/v1/expenses/{shares_id}/receipt",
                headers=aarav_h,
                files={
                    "file": (
                        "big.png",
                        b"\x89PNG\r\n\x1a\n" + b"0" * (5 * 1024 * 1024 + 32),
                        "image/png",
                    )
                },
            )
            assert oversized.status_code == 413

            valid_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR-receipt"
            rcpt_up = await client.post(
                f"/api/v1/expenses/{shares_id}/receipt",
                headers=aarav_h,
                files={"file": ("bill.png", valid_png, "image/png")},
            )
            assert rcpt_up.status_code == 200
            assert rcpt_up.json()["has_receipt"] is True
            assert "/storage/v1/object/sign/receipts/" in rcpt_up.json()["receipt_url"]

            rcpt_del = await client.delete(
                f"/api/v1/expenses/{shares_id}/receipt", headers=aarav_h
            )
            assert rcpt_del.status_code == 200
            assert rcpt_del.json()["has_receipt"] is False
            assert len(fake_admin.deleted) == 1

            # 5. Soft delete -> balances drop -> Restore Undo -> balances match again
            before_del_grp = (
                await client.get(f"/api/v1/groups/{group_id}", headers=aarav_h)
            ).json()
            assert before_del_grp["total_spend_paise"] == 47000

            del_res = await client.delete(
                f"/api/v1/expenses/{shares_id}", headers=priya_h
            )
            assert del_res.status_code == 200
            assert del_res.json()["deleted_at"] is not None

            after_del_grp = (
                await client.get(f"/api/v1/groups/{group_id}", headers=aarav_h)
            ).json()
            assert after_del_grp["total_spend_paise"] == 35000
            assert (
                await client.get(f"/api/v1/expenses/{shares_id}", headers=aarav_h)
            ).status_code == 404

            restore_res = await client.post(
                f"/api/v1/expenses/{shares_id}/restore", headers=priya_h
            )
            assert restore_res.status_code == 200
            assert restore_res.json()["deleted_at"] is None
            assert (
                await client.get(f"/api/v1/groups/{group_id}", headers=aarav_h)
            ).json()["total_spend_paise"] == 47000

            # 6. Search, category filter, IST date range, & keyset cursor pagination
            p1 = await client.get(
                f"/api/v1/expenses?group_id={group_id}&limit=2", headers=aarav_h
            )
            assert p1.status_code == 200
            page1 = p1.json()
            assert len(page1["expenses"]) == 2
            assert page1["next_cursor"] is not None

            p2 = await client.get(
                f"/api/v1/expenses?group_id={group_id}&limit=2&cursor={page1['next_cursor']}",
                headers=aarav_h,
            )
            assert p2.status_code == 200
            page2 = p2.json()
            assert len(page2["expenses"]) == 2
            seen_ids = [e["id"] for e in page1["expenses"] + page2["expenses"]]
            assert len(set(seen_ids)) == 4

            search_res = await client.get(
                f"/api/v1/expenses?group_id={group_id}&q=chai&category=food&date_from=2026-12-08&date_to=2026-12-08",
                headers=aarav_h,
            )
            assert search_res.status_code == 200
            assert len(search_res.json()["expenses"]) == 1
            assert search_res.json()["expenses"][0]["id"] == exp1["id"]

            # 7. Archiving group blocks mutating expenses
            assert (
                await client.post(f"/api/v1/groups/{group_id}/archive", headers=aarav_h)
            ).status_code == 200
            archived_err = await client.delete(
                f"/api/v1/expenses/{shares_id}", headers=aarav_h
            )
            assert archived_err.status_code == 400
            assert archived_err.json()["code"] == "group_archived"
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_direct_1to1_expenses_and_comments(tmp_path: Path) -> None:
    app, pk, kid, _admin, engine = await _make_test_env(tmp_path)
    aarav_id, priya_id, third_id = uuid4(), uuid4(), uuid4()
    aarav_h = _auth_header(pk, kid, sub=aarav_id, email="a@iitr.ac.in", full_name="Aarav")
    priya_h = _auth_header(pk, kid, sub=priya_id, email="p@iitr.ac.in", full_name="Priya")
    third_h = _auth_header(
        pk, kid, sub=third_id, email="t@iitr.ac.in", full_name="Tanmay"
    )

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            for hdr in (aarav_h, priya_h, third_h):
                assert (await client.get("/api/v1/me", headers=hdr)).status_code == 200

            blocked_direct = await client.post(
                "/api/v1/expenses",
                headers=aarav_h,
                json={
                    "description": "Metro Ticket",
                    "category": "travel",
                    "split_type": "equal",
                    "amount_paise": 2000,
                    "occurred_at": "2026-12-09T05:00:00Z",
                    "payers": [{"user_id": str(aarav_id), "amount_paise": 2000}],
                    "splits": [
                        {"user_id": str(aarav_id)},
                        {"user_id": str(priya_id)},
                    ],
                },
            )
            assert blocked_direct.status_code == 403

            req = await client.post(
                "/api/v1/friends",
                headers=aarav_h,
                json={"email": "p@iitr.ac.in"},
            )
            assert req.status_code == 201
            friendship_id = req.json()["friendship_id"]
            assert (
                await client.post(
                    f"/api/v1/friends/{friendship_id}/accept", headers=priya_h
                )
            ).status_code == 200

            bad_three = await client.post(
                "/api/v1/expenses",
                headers=aarav_h,
                json={
                    "description": "Dinner",
                    "category": "food",
                    "split_type": "equal",
                    "amount_paise": 3000,
                    "occurred_at": "2026-12-09T05:00:00Z",
                    "payers": [{"user_id": str(aarav_id), "amount_paise": 3000}],
                    "splits": [
                        {"user_id": str(aarav_id)},
                        {"user_id": str(priya_id)},
                        {"user_id": str(third_id)},
                    ],
                },
            )
            assert bad_three.status_code == 422

            direct_res = await client.post(
                "/api/v1/expenses",
                headers=aarav_h,
                json={
                    "description": "Coffee Together",
                    "category": "food",
                    "split_type": "equal",
                    "amount_paise": 5000,
                    "occurred_at": "2026-12-09T06:00:00Z",
                    "payers": [{"user_id": str(aarav_id), "amount_paise": 5000}],
                    "splits": [
                        {"user_id": str(aarav_id)},
                        {"user_id": str(priya_id)},
                    ],
                },
            )
            assert direct_res.status_code == 201
            exp_id = direct_res.json()["id"]

            a_friends = (await client.get("/api/v1/friends", headers=aarav_h)).json()
            assert a_friends["direct_net_paise"] == 2500
            p_friends = (await client.get("/api/v1/friends", headers=priya_h)).json()
            assert p_friends["direct_net_paise"] == -2500

            friend_exps = (
                await client.get(
                    f"/api/v1/expenses?friend_id={priya_id}", headers=aarav_h
                )
            ).json()
            assert len(friend_exps["expenses"]) == 1

            c_res = await client.post(
                f"/api/v1/expenses/{exp_id}/comments",
                headers=priya_h,
                json={"body": "I will UPI you tonight!"},
            )
            assert c_res.status_code == 201
            comment_id = c_res.json()["id"]

            assert (
                await client.delete(
                    f"/api/v1/expenses/{exp_id}/comments/{comment_id}",
                    headers=aarav_h,
                )
            ).status_code == 403
            assert (
                await client.delete(
                    f"/api/v1/expenses/{exp_id}/comments/{comment_id}",
                    headers=priya_h,
                )
            ).status_code == 204
    finally:
        await engine.dispose()
