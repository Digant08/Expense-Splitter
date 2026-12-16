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
from app.core.rate_limit import reset_rate_limiters
from app.db.base import Base
from app.db.models import Expense, ExpensePayer, ExpenseSplit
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


class _NoopSupabaseAdmin(SupabaseAdminGateway):
    pass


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
            "exp": int((now + timedelta(minutes=30)).timestamp()),
            "app_metadata": {"email_verified": True, "provider": "email"},
            "user_metadata": {"full_name": full_name},
        },
        private_key,
        algorithm="ES256",
        headers={"kid": kid},
    )


async def _setup_env(
    tmp_path: Path,
) -> tuple[
    Any,
    ec.EllipticCurvePrivateKey,
    str,
    async_sessionmaker[AsyncSession],
    Any,
]:
    reset_rate_limiters()
    private_key = ec.generate_private_key(ec.SECP256R1())
    jwk_dict = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(private_key.public_key()))
    jwk_dict["kid"] = "friends-kid"
    jwks_provider = _FakeJWKS(jwk_dict)

    db_url = f"sqlite+aiosqlite:///{tmp_path / 'friends_balances.db'}"
    engine = build_engine(db_url)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_maker = async_sessionmaker(
        bind=engine, class_=AsyncSession, expire_on_commit=False
    )
    settings = Settings(
        APP_ENV="test",
        DATABASE_URL=db_url,
        SUPABASE_URL="https://mockproj.supabase.co",
        SUPABASE_JWT_AUDIENCE="authenticated",
    )

    async def override_db() -> AsyncGenerator[AsyncSession]:
        async with session_maker() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    app = create_app()
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_jwks_provider] = lambda: jwks_provider
    app.dependency_overrides[get_supabase_admin] = lambda: _NoopSupabaseAdmin(settings)
    return app, private_key, "friends-kid", session_maker, engine


@pytest.mark.asyncio
async def test_group_nonzero_balance_blocks_leave_and_removal(tmp_path: Path) -> None:
    app, priv, kid, session_maker, engine = await _setup_env(tmp_path)
    aarav_id, rohan_id = uuid4(), uuid4()
    aarav_tok = _mint_token(
        priv, kid, sub=aarav_id, email="aarav@iitr.ac.in", full_name="Aarav Mehta"
    )
    rohan_tok = _mint_token(
        priv, kid, sub=rohan_id, email="rohan@iitr.ac.in", full_name="Rohan Sharma"
    )

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            for tok in (aarav_tok, rohan_tok):
                await client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok}"})

            grp_res = await client.post(
                "/api/v1/groups",
                json={"name": "Goa Sem-Break '26", "group_type": "trip"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            group_id = grp_res.json()["id"]
            await client.post(
                f"/api/v1/groups/{group_id}/members",
                json={"email": "rohan@iitr.ac.in", "role": "member"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )

            exp_id = uuid4()
            async with session_maker() as session:
                session.add(
                    Expense(
                        id=exp_id,
                        group_id=UUID(group_id),
                        created_by=aarav_id,
                        description="Ferry tickets",
                        category="travel",
                        split_type="equal",
                        amount_paise=10000,
                        occurred_at=datetime.now(UTC),
                        notes="",
                    )
                )
                await session.flush()
                session.add(
                    ExpensePayer(expense_id=exp_id, user_id=aarav_id, amount_paise=10000)
                )
                session.add_all(
                    [
                        ExpenseSplit(
                            expense_id=exp_id, user_id=aarav_id, amount_paise=5000
                        ),
                        ExpenseSplit(
                            expense_id=exp_id, user_id=rohan_id, amount_paise=5000
                        ),
                    ]
                )
                await session.commit()

            list_res = await client.get(
                "/api/v1/groups",
                headers={"Authorization": f"Bearer {rohan_tok}"},
            )
            assert list_res.status_code == 200
            assert list_res.json()["total_net_paise"] == -5000
            assert list_res.json()["groups"][0]["total_spend_paise"] == 10000

            blocked_leave = await client.post(
                f"/api/v1/groups/{group_id}/leave",
                headers={"Authorization": f"Bearer {rohan_tok}"},
            )
            assert blocked_leave.status_code == 409
            assert blocked_leave.json()["code"] == "nonzero_balance"

            blocked_remove = await client.delete(
                f"/api/v1/groups/{group_id}/members/{rohan_id}",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert blocked_remove.status_code == 409
            assert blocked_remove.json()["code"] == "nonzero_balance"
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_friends_requests_direct_1to1_balances_and_removal_guard(
    tmp_path: Path,
) -> None:
    app, priv, kid, _session_maker, engine = await _setup_env(tmp_path)
    aarav_id, rohan_id, kabir_id = uuid4(), uuid4(), uuid4()

    aarav_tok = _mint_token(
        priv, kid, sub=aarav_id, email="aarav@iitr.ac.in", full_name="Aarav Mehta"
    )
    rohan_tok = _mint_token(
        priv, kid, sub=rohan_id, email="rohan@iitr.ac.in", full_name="Rohan Sharma"
    )
    kabir_tok = _mint_token(
        priv, kid, sub=kabir_id, email="kabir@iitr.ac.in", full_name="Kabir Verma"
    )

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            for tok in (aarav_tok, rohan_tok, kabir_tok):
                await client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok}"})

            # Self-add & missing user checks
            self_res = await client.post(
                "/api/v1/friends",
                json={"email": "aarav@iitr.ac.in"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert self_res.status_code == 400
            assert self_res.json()["code"] == "self_friend"

            missing_res = await client.post(
                "/api/v1/friends",
                json={"email": "nobody@iitr.ac.in"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert missing_res.status_code == 404

            # Send & accept friend request
            req_res = await client.post(
                "/api/v1/friends",
                json={"email": "rohan@iitr.ac.in"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert req_res.status_code == 201
            friendship_id = req_res.json()["friendship_id"]
            assert req_res.json()["direction"] == "outgoing"

            rohan_view = await client.get(
                "/api/v1/friends",
                headers={"Authorization": f"Bearer {rohan_tok}"},
            )
            assert len(rohan_view.json()["incoming_requests"]) == 1

            acc_res = await client.post(
                f"/api/v1/friends/{friendship_id}/accept",
                headers={"Authorization": f"Bearer {rohan_tok}"},
            )
            assert acc_res.status_code == 200
            assert acc_res.json()["status"] == "accepted"

            # Reciprocal request auto-accepts between Aarav and Kabir
            k_req = await client.post(
                "/api/v1/friends",
                json={"email": "kabir@iitr.ac.in"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert k_req.status_code == 201
            auto_acc = await client.post(
                "/api/v1/friends",
                json={"email": "aarav@iitr.ac.in"},
                headers={"Authorization": f"Bearer {kabir_tok}"},
            )
            assert auto_acc.status_code == 201
            assert auto_acc.json()["status"] == "accepted"

            # Shared active group count check + 1:1 non-group expense ₹500 split 50/50
            grp_res = await client.post(
                "/api/v1/groups",
                json={"name": "Hostel C-304", "group_type": "room"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            await client.post(
                f"/api/v1/groups/{grp_res.json()['id']}/members",
                json={"email": "rohan@iitr.ac.in", "role": "member"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )

            direct_exp = await client.post(
                "/api/v1/expenses",
                headers={"Authorization": f"Bearer {aarav_tok}"},
                json={
                    "description": "Cutting chai & samosa",
                    "category": "food",
                    "split_type": "equal",
                    "amount_paise": 50000,
                    "occurred_at": datetime.now(UTC).isoformat(),
                    "payers": [{"user_id": str(aarav_id), "amount_paise": 50000}],
                    "splits": [
                        {"user_id": str(aarav_id)},
                        {"user_id": str(rohan_id)},
                    ],
                },
            )
            assert direct_exp.status_code == 201
            direct_exp_id = direct_exp.json()["id"]

            aarav_friends = (
                await client.get(
                    "/api/v1/friends",
                    headers={"Authorization": f"Bearer {aarav_tok}"},
                )
            ).json()
            rohan_entry = next(
                f for f in aarav_friends["friends"] if f["user_id"] == str(rohan_id)
            )
            assert rohan_entry["direct_net_paise"] == 25000
            assert rohan_entry["shared_groups_count"] == 1
            assert aarav_friends["direct_net_paise"] == 25000

            rohan_friends = (
                await client.get(
                    "/api/v1/friends",
                    headers={"Authorization": f"Bearer {rohan_tok}"},
                )
            ).json()
            aarav_entry = next(
                f for f in rohan_friends["friends"] if f["user_id"] == str(aarav_id)
            )
            assert aarav_entry["direct_net_paise"] == -25000

            # Cannot remove friend with non-zero 1:1 balance
            del_blocked = await client.delete(
                f"/api/v1/friends/{friendship_id}",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert del_blocked.status_code == 409
            assert del_blocked.json()["code"] == "nonzero_balance"

            # Deleting the 1:1 expense clears balance -> removal & re-add succeed
            await client.delete(
                f"/api/v1/expenses/{direct_exp_id}",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )

            del_ok = await client.delete(
                f"/api/v1/friends/{friendship_id}",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert del_ok.status_code == 200
            assert del_ok.json()["removed"] is True

            re_req = await client.post(
                "/api/v1/friends",
                json={"email": "rohan@iitr.ac.in"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert re_req.status_code == 201
            assert re_req.json()["direction"] == "outgoing"
    finally:
        await engine.dispose()
