import asyncio
import time
from dataclasses import dataclass
from typing import Annotated, Any
from urllib.parse import quote
from uuid import UUID

import httpx
import jwt
import sqlalchemy as sa
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.errors import ApiError
from app.db.models import Profile
from app.db.session import get_db

_AUTH_USERS_TABLE = sa.table(
    "users",
    sa.column("id", sa.Uuid()),
    sa.column("email", sa.String()),
    sa.column("email_confirmed_at", sa.DateTime(timezone=True)),
    sa.column("deleted_at", sa.DateTime(timezone=True)),
    schema="auth",
)

ALLOWED_JWT_ALGORITHMS = {"ES256", "RS256"}
_bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(slots=True)
class AuthenticatedUser:
    """Verified Supabase user bound to an active SplitIt Profile row."""

    id: UUID
    email: str
    profile: Profile
    claims: dict[str, Any]


class JWKSProvider:
    """Fetches and caches Supabase Auth JWKS keys with automatic key-id refresh."""

    def __init__(self) -> None:
        self._keys_by_kid: dict[str, dict[str, Any]] = {}
        self._expires_at: float = 0.0
        self._lock = asyncio.Lock()

    def clear(self) -> None:
        self._keys_by_kid.clear()
        self._expires_at = 0.0

    async def get_signing_key(
        self,
        settings: Settings,
        kid: str | None,
        *,
        force_refresh: bool = False,
    ) -> Any:
        now = time.monotonic()
        if not force_refresh and self._keys_by_kid and now < self._expires_at:
            jwk_dict = self._select_jwk(kid)
            if jwk_dict is not None:
                return jwt.PyJWK.from_dict(jwk_dict).key

        async with self._lock:
            now = time.monotonic()
            if force_refresh or not self._keys_by_kid or now >= self._expires_at:
                await self._refresh(settings)
            elif kid and kid not in self._keys_by_kid:
                await self._refresh(settings)

        jwk_dict = self._select_jwk(kid)
        if jwk_dict is None:
            raise ApiError(401, "invalid_token", "Signing key not found for token.")
        return jwt.PyJWK.from_dict(jwk_dict).key

    def _select_jwk(self, kid: str | None) -> dict[str, Any] | None:
        if kid and kid in self._keys_by_kid:
            return self._keys_by_kid[kid]
        if not kid and len(self._keys_by_kid) == 1:
            return next(iter(self._keys_by_kid.values()))
        return None

    async def _refresh(self, settings: Settings) -> None:
        jwks_url = f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/.well-known/jwks.json"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(jwks_url)
                response.raise_for_status()
                body = response.json()
        except httpx.HTTPError as exc:
            raise ApiError(
                503,
                "auth_jwks_unavailable",
                "Unable to fetch Supabase signing keys.",
            ) from exc

        raw_keys = body.get("keys")
        if not isinstance(raw_keys, list) or not raw_keys:
            raise ApiError(503, "auth_jwks_unavailable", "Supabase JWKS payload empty.")

        parsed: dict[str, dict[str, Any]] = {}
        for entry in raw_keys:
            if isinstance(entry, dict):
                key_id = str(entry.get("kid", "default"))
                parsed[key_id] = entry
        self._keys_by_kid = parsed
        self._expires_at = time.monotonic() + settings.JWKS_CACHE_TTL_SECONDS


class SupabaseAdminGateway:
    """Backend-only Supabase Storage & Auth Admin REST client (uses service_role)."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def _require_configured(self) -> tuple[str, str]:
        url = self._settings.SUPABASE_URL.strip().rstrip("/")
        key = self._settings.SUPABASE_SERVICE_ROLE_KEY.strip()
        if not url or not key:
            raise ApiError(
                503,
                "supabase_admin_unconfigured",
                "Supabase admin credentials are not configured on the backend.",
            )
        return url, key

    async def upload_storage_object(
        self,
        *,
        bucket: str,
        object_path: str,
        payload: bytes,
        content_type: str,
        public: bool,
    ) -> str:
        """Upload binary payload to Supabase Storage bucket."""
        base_url, service_key = self._require_configured()
        encoded_path = "/".join(quote(part, safe="") for part in object_path.split("/"))
        upload_url = f"{base_url}/storage/v1/object/{bucket}/{encoded_path}"

        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": content_type,
            "x-upsert": "true",
            "cache-control": "max-age=3600",
        }
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                res = await client.post(upload_url, content=payload, headers=headers)
        except httpx.HTTPError as exc:
            raise ApiError(
                502, "storage_upload_failed", f"Failed to upload {bucket} asset."
            ) from exc

        if res.status_code not in (200, 201):
            raise ApiError(
                502,
                "storage_upload_failed",
                f"Storage rejected the {bucket} upload.",
                details={"status": res.status_code},
            )
        if public:
            return f"{base_url}/storage/v1/object/public/{bucket}/{encoded_path}"
        return object_path

    async def delete_storage_object(self, *, bucket: str, object_path: str) -> None:
        """Delete an asset from a Supabase Storage bucket, ignoring transient errors."""
        base_url, service_key = self._require_configured()
        encoded_path = "/".join(quote(part, safe="") for part in object_path.split("/"))
        delete_url = f"{base_url}/storage/v1/object/{bucket}/{encoded_path}"
        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                await client.delete(delete_url, headers=headers)
        except httpx.HTTPError:
            return

    async def create_signed_url(
        self,
        *,
        bucket: str,
        object_path: str,
        expires_in: int = 900,
    ) -> str:
        """Create a short-lived signed download URL for a private storage object."""
        base_url, service_key = self._require_configured()
        encoded_path = "/".join(quote(part, safe="") for part in object_path.split("/"))
        sign_url = f"{base_url}/storage/v1/object/sign/{bucket}/{encoded_path}"
        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(
                    sign_url, json={"expiresIn": expires_in}, headers=headers
                )
        except httpx.HTTPError as exc:
            raise ApiError(
                502, "storage_sign_failed", "Failed to sign receipt download URL."
            ) from exc

        if res.status_code != 200:
            raise ApiError(
                502,
                "storage_sign_failed",
                "Storage refused to sign receipt URL.",
                details={"status": res.status_code},
            )
        raw_signed = res.json().get("signedURL") or res.json().get("signedUrl")
        if not isinstance(raw_signed, str) or not raw_signed:
            raise ApiError(
                502, "storage_sign_failed", "Invalid signed URL returned by storage."
            )
        if raw_signed.startswith("https://") or raw_signed.startswith("http://"):
            return raw_signed
        if raw_signed.startswith("/storage/"):
            return f"{base_url}{raw_signed}"
        normalized = raw_signed if raw_signed.startswith("/") else f"/{raw_signed}"
        return f"{base_url}/storage/v1{normalized}"

    async def upload_avatar(
        self,
        *,
        object_path: str,
        payload: bytes,
        content_type: str,
    ) -> str:
        return await self.upload_storage_object(
            bucket="avatars",
            object_path=object_path,
            payload=payload,
            content_type=content_type,
            public=True,
        )

    async def delete_avatar_prefix(self, object_path: str) -> None:
        await self.delete_storage_object(bucket="avatars", object_path=object_path)

    async def upload_receipt(
        self,
        *,
        object_path: str,
        payload: bytes,
        content_type: str,
    ) -> str:
        return await self.upload_storage_object(
            bucket="receipts",
            object_path=object_path,
            payload=payload,
            content_type=content_type,
            public=False,
        )

    async def delete_receipt(self, object_path: str) -> None:
        await self.delete_storage_object(bucket="receipts", object_path=object_path)

    async def get_receipt_signed_url(
        self, object_path: str, *, expires_in: int = 900
    ) -> str:
        return await self.create_signed_url(
            bucket="receipts", object_path=object_path, expires_in=expires_in
        )

    async def delete_auth_user(self, user_id: UUID) -> None:
        base_url, service_key = self._require_configured()
        url = f"{base_url}/auth/v1/admin/users/{user_id}"
        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.delete(url, headers=headers)
        except httpx.HTTPError as exc:
            raise ApiError(
                502,
                "auth_admin_failed",
                "Failed to remove account from authentication provider.",
            ) from exc

        if res.status_code not in (200, 204, 404):
            raise ApiError(
                502,
                "auth_admin_failed",
                "Authentication provider rejected account deletion.",
                details={"status": res.status_code},
            )


_default_jwks_provider = JWKSProvider()


def get_jwks_provider() -> JWKSProvider:
    """FastAPI dependency returning the JWKS provider instance."""
    return _default_jwks_provider


def get_supabase_admin(
    settings: Annotated[Settings, Depends(get_settings)],
) -> SupabaseAdminGateway:
    """FastAPI dependency returning the backend-only Supabase admin client."""
    return SupabaseAdminGateway(settings)


async def decode_and_verify_jwt(
    token: str,
    settings: Settings,
    jwks_provider: JWKSProvider,
) -> dict[str, Any]:
    """Decode and cryptographically verify a Supabase access JWT."""
    if not settings.supabase_configured:
        raise ApiError(503, "auth_not_configured", "Authentication is not configured.")

    try:
        header = jwt.get_unverified_header(token)
    except jwt.InvalidTokenError as exc:
        raise ApiError(401, "invalid_token", "Malformed bearer token.") from exc

    alg = header.get("alg")
    if not isinstance(alg, str) or alg not in ALLOWED_JWT_ALGORITHMS:
        raise ApiError(401, "invalid_token", "Unsupported token signing algorithm.")

    raw_kid = header.get("kid")
    kid = raw_kid if isinstance(raw_kid, str) else None
    signing_key = await jwks_provider.get_signing_key(settings, kid)

    expected_issuer = f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1"
    try:
        payload = jwt.decode(
            token,
            key=signing_key,
            algorithms=[alg],
            audience=settings.SUPABASE_JWT_AUDIENCE,
            issuer=expected_issuer,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise ApiError(401, "token_expired", "Your session has expired.") from exc
    except jwt.InvalidTokenError as exc:
        raise ApiError(401, "invalid_token", "Invalid authentication token.") from exc

    if payload.get("role") != "authenticated" or payload.get("is_anonymous") is True:
        raise ApiError(403, "forbidden", "Authenticated user credentials are required.")

    return payload


async def _ensure_verified_email(
    db: AsyncSession,
    user_id: UUID,
    claims: dict[str, Any],
) -> str:
    """Verify confirmed email via auth.users on Postgres (or app_metadata in tests)."""
    bind = db.get_bind()
    dialect_name = bind.dialect.name if bind is not None else "sqlite"

    if dialect_name == "postgresql":
        row = (
            await db.execute(
                select(
                    _AUTH_USERS_TABLE.c.email,
                    _AUTH_USERS_TABLE.c.email_confirmed_at,
                    _AUTH_USERS_TABLE.c.deleted_at,
                ).where(_AUTH_USERS_TABLE.c.id == user_id)
            )
        ).first()
        if row is None or row.deleted_at is not None:
            raise ApiError(401, "account_unavailable", "Account no longer exists.")
        if row.email_confirmed_at is None or not row.email:
            raise ApiError(
                403,
                "email_not_verified",
                "Verify your email address before accessing SplitIt.",
            )
        return str(row.email).strip().lower()

    # Non-Postgres test environment: trust only server/app metadata, never user_metadata
    app_meta = claims.get("app_metadata")
    if not isinstance(app_meta, dict) or app_meta.get("email_verified") is not True:
        raise ApiError(
            403,
            "email_not_verified",
            "Verify your email address before accessing SplitIt.",
        )
    email_claim = claims.get("email")
    if not isinstance(email_claim, str) or "@" not in email_claim:
        raise ApiError(401, "invalid_token", "Verified email claim missing.")
    return email_claim.strip().lower()


def _extract_profile_defaults(
    email: str, claims: dict[str, Any]
) -> tuple[str, str | None]:
    user_meta = claims.get("user_metadata")
    raw_name = ""
    raw_avatar = None
    if isinstance(user_meta, dict):
        raw_name = str(user_meta.get("full_name") or user_meta.get("name") or "").strip()
        candidate_avatar = user_meta.get("avatar_url") or user_meta.get("picture")
        if isinstance(candidate_avatar, str) and candidate_avatar.startswith("https://"):
            raw_avatar = candidate_avatar.strip()
    full_name = (raw_name or email.split("@", 1)[0])[:120]
    return full_name, raw_avatar


async def get_current_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
    settings: Annotated[Settings, Depends(get_settings)],
    jwks_provider: Annotated[JWKSProvider, Depends(get_jwks_provider)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AuthenticatedUser:
    """Authenticate Bearer JWT, check email verification, and load active Profile."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise ApiError(401, "missing_token", "Authorization Bearer token is required.")

    claims = await decode_and_verify_jwt(credentials.credentials, settings, jwks_provider)
    try:
        user_id = UUID(str(claims["sub"]))
    except ValueError as exc:
        raise ApiError(401, "invalid_token", "Invalid user subject in token.") from exc

    bind = db.get_bind()
    dialect_name = bind.dialect.name if bind is not None else "sqlite"

    if dialect_name == "postgresql":
        # Fetch auth verification + attached Profile ORM instance in one round-trip.
        joined = (
            await db.execute(
                select(
                    _AUTH_USERS_TABLE.c.email,
                    _AUTH_USERS_TABLE.c.email_confirmed_at,
                    _AUTH_USERS_TABLE.c.deleted_at,
                    Profile,
                )
                .select_from(
                    _AUTH_USERS_TABLE.outerjoin(
                        Profile, Profile.id == _AUTH_USERS_TABLE.c.id
                    )
                )
                .where(_AUTH_USERS_TABLE.c.id == user_id)
            )
        ).first()
        if joined is None or joined[2] is not None:
            raise ApiError(401, "account_unavailable", "Account no longer exists.")
        if joined[1] is None or not joined[0]:
            raise ApiError(
                403,
                "email_not_verified",
                "Verify your email address before accessing SplitIt.",
            )
        verified_email = str(joined[0]).strip().lower()
        profile_obj = joined[3]
        if profile_obj is not None:
            if profile_obj.deleted_at is not None:
                raise ApiError(401, "account_deleted", "This account has been deleted.")
            if profile_obj.email != verified_email:
                profile_obj.email = verified_email
                await db.flush()
            request.state.current_user_id = user_id
            return AuthenticatedUser(
                id=user_id,
                email=profile_obj.email,
                profile=profile_obj,
                claims=claims,
            )

        default_name, default_avatar = _extract_profile_defaults(verified_email, claims)
        profile_obj = Profile(
            id=user_id,
            email=verified_email,
            full_name=default_name,
            avatar_url=default_avatar,
        )
        db.add(profile_obj)
        await db.flush()
        request.state.current_user_id = user_id
        return AuthenticatedUser(
            id=user_id,
            email=profile_obj.email,
            profile=profile_obj,
            claims=claims,
        )

    verified_email = await _ensure_verified_email(db, user_id, claims)

    profile = await db.scalar(select(Profile).where(Profile.id == user_id))
    if profile is not None:
        if profile.deleted_at is not None:
            raise ApiError(401, "account_deleted", "This account has been deleted.")
        if profile.email != verified_email:
            profile.email = verified_email
            await db.flush()
    else:
        default_name, default_avatar = _extract_profile_defaults(verified_email, claims)
        profile = Profile(
            id=user_id,
            email=verified_email,
            full_name=default_name,
            avatar_url=default_avatar,
        )
        db.add(profile)
        await db.flush()

    request.state.current_user_id = user_id
    return AuthenticatedUser(
        id=user_id,
        email=profile.email,
        profile=profile,
        claims=claims,
    )
