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
from app.db.models import Invite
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
    jwk_dict["kid"] = "groups-kid"
    jwks_provider = _FakeJWKS(jwk_dict)

    db_url = f"sqlite+aiosqlite:///{tmp_path / 'groups_invites.db'}"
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
    return app, private_key, "groups-kid", session_maker, engine


@pytest.mark.asyncio
async def test_group_lifecycle_invites_and_member_roles(tmp_path: Path) -> None:
    app, priv, kid, session_maker, engine = await _setup_env(tmp_path)
    aarav_id = uuid4()
    rohan_id = uuid4()
    priya_id = uuid4()
    outsider_id = uuid4()

    aarav_tok = _mint_token(
        priv, kid, sub=aarav_id, email="aarav@iitr.ac.in", full_name="Aarav Mehta"
    )
    rohan_tok = _mint_token(
        priv, kid, sub=rohan_id, email="rohan@iitr.ac.in", full_name="Rohan Sharma"
    )
    priya_tok = _mint_token(
        priv, kid, sub=priya_id, email="priya@iitr.ac.in", full_name="Priya Nair"
    )
    outsider_tok = _mint_token(
        priv, kid, sub=outsider_id, email="outsider@iitr.ac.in", full_name="Outsider"
    )

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            for tok in (aarav_tok, rohan_tok, priya_tok, outsider_tok):
                me_res = await client.get(
                    "/api/v1/me", headers={"Authorization": f"Bearer {tok}"}
                )
                assert me_res.status_code == 200

            # 1. Create group -> creator is admin
            create_res = await client.post(
                "/api/v1/groups",
                json={"name": "Goa Sem-Break '26", "group_type": "trip"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert create_res.status_code == 201
            group = create_res.json()
            group_id = group["id"]
            assert group["my_role"] == "admin"
            assert group["group_type"] == "trip"
            assert len(group["members"]) == 1

            # 2. Generate invite + add Priya by email
            inv_res = await client.post(
                f"/api/v1/groups/{group_id}/invites",
                json={"expires_in_hours": 48},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert inv_res.status_code == 201
            invite = inv_res.json()
            assert invite["status"] == "active"

            add_priya = await client.post(
                f"/api/v1/groups/{group_id}/members",
                json={"email": "priya@iitr.ac.in", "role": "member"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert add_priya.status_code == 200
            assert len(add_priya.json()["members"]) == 2

            # Outsider cannot view group detail
            denied = await client.get(
                f"/api/v1/groups/{group_id}",
                headers={"Authorization": f"Bearer {outsider_tok}"},
            )
            assert denied.status_code == 403

            # 3. Rohan previews invite & joins
            prev = await client.get(
                f"/api/v1/invites/{invite['code']}",
                headers={"Authorization": f"Bearer {rohan_tok}"},
            )
            assert prev.status_code == 200
            assert prev.json()["group_name"] == "Goa Sem-Break '26"
            assert prev.json()["is_already_member"] is False

            join_res = await client.post(
                f"/api/v1/invites/{invite['code']}/join",
                headers={"Authorization": f"Bearer {rohan_tok}"},
            )
            assert join_res.status_code == 200
            assert join_res.json()["my_role"] == "member"
            assert len(join_res.json()["members"]) == 3

            # Non-admin cannot rename or create invites
            rohan_rename = await client.patch(
                f"/api/v1/groups/{group_id}",
                json={"name": "Nope"},
                headers={"Authorization": f"Bearer {rohan_tok}"},
            )
            assert rohan_rename.status_code == 403
            rohan_inv = await client.post(
                f"/api/v1/groups/{group_id}/invites",
                json={"expires_in_hours": 24},
                headers={"Authorization": f"Bearer {rohan_tok}"},
            )
            assert rohan_inv.status_code == 403

            # 4. Revoke & expired invite checks
            revoke_res = await client.post(
                f"/api/v1/groups/{group_id}/invites/{invite['id']}/revoke",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert revoke_res.status_code == 200
            assert revoke_res.json()["status"] == "revoked"

            join_revoked = await client.post(
                f"/api/v1/invites/{invite['code']}/join",
                headers={"Authorization": f"Bearer {outsider_tok}"},
            )
            assert join_revoked.status_code == 410
            assert join_revoked.json()["code"] == "invite_revoked"

            async with session_maker() as session:
                session.add(
                    Invite(
                        group_id=UUID(group_id),
                        code="EXPIRED-99",
                        created_by=aarav_id,
                        expires_at=datetime.now(UTC) - timedelta(hours=2),
                    )
                )
                await session.commit()

            join_expired = await client.post(
                "/api/v1/invites/EXPIRED-99/join",
                headers={"Authorization": f"Bearer {outsider_tok}"},
            )
            assert join_expired.status_code == 410
            assert join_expired.json()["code"] == "invite_expired"

            # 5. Last-admin guard & promotion
            solo_admin_leave = await client.post(
                f"/api/v1/groups/{group_id}/leave",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert solo_admin_leave.status_code == 409
            assert solo_admin_leave.json()["code"] == "last_admin"

            demote_self = await client.patch(
                f"/api/v1/groups/{group_id}/members/{aarav_id}",
                json={"role": "member"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert demote_self.status_code == 409
            assert demote_self.json()["code"] == "last_admin"

            promote_priya = await client.patch(
                f"/api/v1/groups/{group_id}/members/{priya_id}",
                json={"role": "admin"},
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert promote_priya.status_code == 200
            roles = {m["user_id"]: m["role"] for m in promote_priya.json()["members"]}
            assert roles[str(priya_id)] == "admin"

            # 6. Archive & unarchive + list filter
            arch_res = await client.post(
                f"/api/v1/groups/{group_id}/archive",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert arch_res.status_code == 200
            assert arch_res.json()["archived_at"] is not None

            active_list = await client.get(
                "/api/v1/groups",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert active_list.status_code == 200
            assert active_list.json()["active_groups_count"] == 0
            assert active_list.json()["archived_groups_count"] == 1

            all_list = await client.get(
                "/api/v1/groups?include_archived=true",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert len(all_list.json()["groups"]) == 1

            unarch_res = await client.post(
                f"/api/v1/groups/{group_id}/unarchive",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert unarch_res.status_code == 200
            assert unarch_res.json()["archived_at"] is None

            # 7. Rohan leaves cleanly, Aarav removes Priya
            leave_res = await client.post(
                f"/api/v1/groups/{group_id}/leave",
                headers={"Authorization": f"Bearer {rohan_tok}"},
            )
            assert leave_res.status_code == 200
            assert leave_res.json()["left"] is True

            rem_res = await client.delete(
                f"/api/v1/groups/{group_id}/members/{priya_id}",
                headers={"Authorization": f"Bearer {aarav_tok}"},
            )
            assert rem_res.status_code == 200
            assert len(rem_res.json()["members"]) == 1
    finally:
        await engine.dispose()
