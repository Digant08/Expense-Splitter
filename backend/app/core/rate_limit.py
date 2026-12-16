import asyncio
import math
import time
from collections import defaultdict, deque
from collections.abc import Callable, Coroutine
from typing import Any

from fastapi import Request

from app.core.errors import ApiError


class SlidingWindowRateLimiter:
    """In-memory async sliding-window rate limiter keyed by scope + client identifier."""

    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()
        self._checks_since_sweep = 0

    def _evict_expired_buckets(self, now: float) -> None:
        """Prune idle buckets so memory stays bounded under high key churn."""
        max_window = 3600.0
        stale_keys = [
            bucket_key
            for bucket_key, dq in self._buckets.items()
            if not dq or (now - dq[-1]) > max_window
        ]
        for bucket_key in stale_keys:
            self._buckets.pop(bucket_key, None)

    async def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        async with self._lock:
            self._checks_since_sweep += 1
            if self._checks_since_sweep >= 256 and len(self._buckets) > 256:
                self._evict_expired_buckets(now)
                self._checks_since_sweep = 0

            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                retry_after = max(1, math.ceil(bucket[0] + window_seconds - now))
                raise ApiError(
                    status_code=429,
                    code="rate_limited",
                    message="Too many requests. Please wait before trying again.",
                    details={"retry_after_seconds": retry_after},
                )
            bucket.append(now)

    def clear(self) -> None:
        self._buckets.clear()
        self._checks_since_sweep = 0


rate_limiter = SlidingWindowRateLimiter()


def reset_rate_limiters() -> None:
    """Clear all rate limiter buckets (used in automated test suites)."""
    rate_limiter.clear()


def rate_limit_dependency(
    scope: str,
    max_requests: int,
    window_seconds: int,
) -> Callable[[Request], Coroutine[Any, Any, None]]:
    """Create a FastAPI dependency enforcing rate limits per client IP and route scope."""

    async def _enforce(request: Request) -> None:
        forwarded_for = request.headers.get("x-forwarded-for", "")
        if forwarded_for.strip():
            client_ip = forwarded_for.split(",")[0].strip()
        elif request.client is not None:
            client_ip = request.client.host
        else:
            client_ip = "unknown"

        auth_hint = request.headers.get("authorization", "")[-16:]
        bucket_key = f"{scope}:{client_ip}:{auth_hint}"
        await rate_limiter.check(bucket_key, max_requests, window_seconds)

    return _enforce
