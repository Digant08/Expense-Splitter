import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app


@pytest.mark.asyncio
async def test_health_endpoints_and_security_headers() -> None:
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["service"] == "splitit-api"
        assert "supabase_configured" in body
        assert res.headers["x-content-type-options"] == "nosniff"
        assert res.headers["x-frame-options"] == "DENY"

        db_res = await client.get("/api/v1/health/db")
        assert db_res.status_code == 200
        db_body = db_res.json()
        assert db_body["status"] == "ok"
        assert db_body["database"] == "connected"


@pytest.mark.asyncio
async def test_standard_error_format() -> None:
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/nonexistent-route")
        assert res.status_code == 404
        payload = res.json()
        assert payload["code"] == "http_404"
        assert isinstance(payload["message"], str)
        assert "details" in payload
