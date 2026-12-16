import asyncio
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
from app.db.models import Group, GroupMember, Profile
from app.db.session import build_engine, get_db
from app.main import create_app


class FakeJWKSProvider(JWKSProvider):
    """In-memory JWKS provider initialized with an ephemeral EC P-256 public key."""

    def __init__(self, jwk_dict: dict[str, Any]) -> None:
        super().__init__()
        self._jwk_dict = jwk_dict

    async def get_signing_key(
        self,
        settings: Settings,
        kid: str | None,
        *,
        force_refresh: bool = False,
    ) -> Any:
        _ = (settings, force_refresh)
        if kid != self._jwk_dict["kid"]:
            from app.core.errors import ApiError

            raise ApiError(401, "invalid_token", "Unknown key id.")
        return jwt.PyJWK.from_dict(self._jwk_dict).key


class FakeSupabaseAdmin(SupabaseAdminGateway):
    """Fake Storage + Auth Admin client recording uploads and deletions in memory."""

    def __init__(self, settings: Settings) -> None:
        super().__init__(settings)
        self.uploaded: dict[str, tuple[bytes, str]] = {}
        self.deleted_paths: list[str] = []
        self.deleted_users: list[UUID] = []

    async def upload_avatar(
        self,
        *,
        object_path: str,
        payload: bytes,
        content_type: str,
    ) -> str:
        self.uploaded[object_path] = (payload, content_type)
        base = self._settings.SUPABASE_URL.rstrip("/")
        return f"{base}/storage/v1/object/public/avatars/{object_path}"

    async def delete_avatar_prefix(self, object_path: str) -> None:
        self.deleted_paths.append(object_path)

    async def delete_auth_user(self, user_id: UUID) -> None:
        self.deleted_users.append(user_id)


def _mint_es256_token(
    private_key: ec.EllipticCurvePrivateKey,
    kid: str,
    *,
    sub: UUID,
    email: str = "aarav@iitb.ac.in",
    issuer: str = "https://mockproj.supabase.co/auth/v1",
    audience: str = "authenticated",
    role: str = "authenticated",
    is_anonymous: bool = False,
    email_verified: bool = True,
    expires_delta: timedelta = timedelta(minutes=15),
    user_metadata: dict[str, Any] | None = None,
) -> str:
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "iss": issuer,
        "aud": audience,
        "sub": str(sub),
        "email": email,
        "role": role,
        "is_anonymous": is_anonymous,
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
        "app_metadata": {"email_verified": email_verified, "provider": "email"},
        "user_metadata": user_metadata
        or {"full_name": "Aarav Mehta", "avatar_url": "https://cdn.example/avatar.png"},
    }
    return jwt.encode(
        payload,
        private_key,
        algorithm="ES256",
        headers={"kid": kid},
    )


async def _setup_test_app(
    tmp_path: Path,
) -> tuple[
    Any,
    ec.EllipticCurvePrivateKey,
    str,
    FakeSupabaseAdmin,
    async_sessionmaker[AsyncSession],
    Any,
]:
    reset_rate_limiters()
    private_key = ec.generate_private_key(ec.SECP256R1())
    jwk_dict = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(private_key.public_key()))
    kid = "test-es256-key-1"
    jwk_dict["kid"] = kid

    settings = Settings(
        APP_ENV="test",
        DATABASE_URL=f"sqlite+aiosqlite:///{tmp_path / 'auth_test.db'}",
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

    fake_jwks = FakeJWKSProvider(jwk_dict)
    fake_admin = FakeSupabaseAdmin(settings)

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_jwks_provider] = lambda: fake_jwks
    app.dependency_overrides[get_supabase_admin] = lambda: fake_admin

    return app, private_key, kid, fake_admin, session_maker, engine


@pytest.mark.asyncio
async def test_jwt_validation_rejects_invalid_expired_and_unverified_tokens(
    tmp_path: Path,
) -> None:
    app, private_key, kid, _admin, _sm, engine = await _setup_test_app(tmp_path)
    uid = uuid4()
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            assert (await client.get("/api/v1/me")).status_code == 401

            hs_token = jwt.encode(
                {"sub": str(uid), "aud": "authenticated"},
                "weak-secret-at-least-32-bytes-long",
                algorithm="HS256",
            )
            res_hs = await client.get(
                "/api/v1/me", headers={"Authorization": f"Bearer {hs_token}"}
            )
            assert res_hs.status_code == 401
            assert res_hs.json()["code"] == "invalid_token"

            expired = _mint_es256_token(
                private_key, kid, sub=uid, expires_delta=timedelta(minutes=-5)
            )
            res_exp = await client.get(
                "/api/v1/me", headers={"Authorization": f"Bearer {expired}"}
            )
            assert res_exp.status_code == 401
            assert res_exp.json()["code"] == "token_expired"

            wrong_iss = _mint_es256_token(
                private_key, kid, sub=uid, issuer="https://evil.example/auth/v1"
            )
            assert (
                await client.get(
                    "/api/v1/me", headers={"Authorization": f"Bearer {wrong_iss}"}
                )
            ).status_code == 401

            unverified = _mint_es256_token(
                private_key,
                kid,
                sub=uid,
                email_verified=False,
                user_metadata={"email_verified": True},
            )
            res_unv = await client.get(
                "/api/v1/me", headers={"Authorization": f"Bearer {unverified}"}
            )
            assert res_unv.status_code == 403
            assert res_unv.json()["code"] == "email_not_verified"
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_me_profile_update_avatar_export_and_delete(tmp_path: Path) -> None:
    app, private_key, kid, fake_admin, _sm, engine = await _setup_test_app(tmp_path)
    uid = uuid4()
    token = _mint_es256_token(private_key, kid, sub=uid)
    headers = {"Authorization": f"Bearer {token}"}

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            me_res = await client.get("/api/v1/me", headers=headers)
            assert me_res.status_code == 200
            profile = me_res.json()
            assert profile["id"] == str(uid)
            assert profile["full_name"] == "Aarav Mehta"
            assert profile["avatar_url"] == "https://cdn.example/avatar.png"

            bad_upi = await client.patch(
                "/api/v1/me", json={"upi_id": "invalid-upi"}, headers=headers
            )
            assert bad_upi.status_code == 422

            bad_avatar_url = await client.patch(
                "/api/v1/me",
                json={"avatar_url": "javascript:alert(1)"},
                headers=headers,
            )
            assert bad_avatar_url.status_code == 422

            patched = await client.patch(
                "/api/v1/me",
                json={"full_name": "Aarav M.", "upi_id": "aarav@okaxis"},
                headers=headers,
            )
            assert patched.status_code == 200
            assert patched.json()["full_name"] == "Aarav M."
            assert patched.json()["upi_id"] == "aarav@okaxis"

            fake_png = await client.post(
                "/api/v1/me/avatar",
                files={"file": ("evil.png", b"<svg>alert(1)</svg>", "image/png")},
                headers=headers,
            )
            assert fake_png.status_code == 400
            assert fake_png.json()["code"] == "invalid_image_signature"

            svg_res = await client.post(
                "/api/v1/me/avatar",
                files={"file": ("avatar.svg", b"<svg/>", "image/svg+xml")},
                headers=headers,
            )
            assert svg_res.status_code == 400

            big_png = b"\x89PNG\r\n\x1a\n" + (b"0" * (5 * 1024 * 1024 + 10))
            too_big = await client.post(
                "/api/v1/me/avatar",
                files={"file": ("big.png", big_png, "image/png")},
                headers=headers,
            )
            assert too_big.status_code == 413

            valid_png = b"\x89PNG\r\n\x1a\n" + (b"\x00" * 64)
            up1 = await client.post(
                "/api/v1/me/avatar",
                files={"file": ("pic.png", valid_png, "image/png")},
                headers=headers,
            )
            assert up1.status_code == 200
            first_url = up1.json()["avatar_url"]
            assert first_url.startswith(
                f"https://mockproj.supabase.co/storage/v1/object/public/avatars/{uid}/"
            )
            assert len(fake_admin.uploaded) == 1

            valid_jpg = b"\xff\xd8\xff\xe0" + (b"\x00" * 32)
            up2 = await client.post(
                "/api/v1/me/avatar",
                files={"file": ("pic.jpg", valid_jpg, "image/jpeg")},
                headers=headers,
            )
            assert up2.status_code == 200
            assert len(fake_admin.deleted_paths) == 1

            exp_res = await client.get("/api/v1/me/export", headers=headers)
            assert exp_res.status_code == 200
            assert exp_res.json()["currency"] == "INR (paise)"
            assert exp_res.json()["profile"]["upi_id"] == "aarav@okaxis"

            del_res = await client.delete("/api/v1/me", headers=headers)
            assert del_res.status_code == 200
            assert del_res.json() == {
                "deleted": True,
                "anonymized_ledger_history": False,
            }
            assert uid in fake_admin.deleted_users
            assert len(fake_admin.deleted_paths) == 2
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_delete_account_anonymizes_group_creator_and_rate_limits(
    tmp_path: Path,
) -> None:
    app, private_key, kid, fake_admin, session_maker, engine = await _setup_test_app(
        tmp_path
    )
    uid = uuid4()
    gid = uuid4()
    token = _mint_es256_token(private_key, kid, sub=uid)
    headers = {"Authorization": f"Bearer {token}"}

    async with session_maker() as db:
        db.add(Profile(id=uid, email="aarav@iitb.ac.in", full_name="Aarav Mehta"))
        await db.flush()
        db.add(
            Group(
                id=gid,
                name="Trip",
                group_type="trip",
                simplify_debts=True,
                created_by=uid,
            )
        )
        await db.flush()
        db.add(GroupMember(group_id=gid, user_id=uid, role="admin"))
        await db.commit()

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            del_res = await client.delete("/api/v1/me", headers=headers)
            assert del_res.status_code == 200
            assert del_res.json() == {
                "deleted": True,
                "anonymized_ledger_history": True,
            }
            assert uid in fake_admin.deleted_users

            # Subsequent requests with old JWT hit account_deleted (401)
            for _ in range(4):
                res = await client.delete("/api/v1/me", headers=headers)
                assert res.status_code == 401

            # 6th request hits rate limit (429)
            limited = await client.delete("/api/v1/me", headers=headers)
            assert limited.status_code == 429
            assert limited.json()["code"] == "rate_limited"
            await asyncio.sleep(0)
    finally:
        await engine.dispose()
