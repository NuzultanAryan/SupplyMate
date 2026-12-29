import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import app
from app.rate_limit import RateLimiter, login_limiter


def test_rate_limiter_blocks_excess_requests():
    lim = RateLimiter(max_requests=2, window_seconds=60)
    lim.check("ip-1")
    lim.check("ip-1")
    with pytest.raises(HTTPException) as exc:
        lim.check("ip-1")
    assert exc.value.status_code == 429
    # Key berbeda tidak terpengaruh
    lim.check("ip-2")


def test_login_endpoint_returns_429_when_rate_limit_enabled(monkeypatch):
    from app.config import settings

    login_limiter.reset()
    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    monkeypatch.setattr(login_limiter, "max_requests", 2)

    client = TestClient(app)
    for _ in range(2):
        r = client.post("/api/auth/login", json={"email": "nobody@supplymate.id", "password": "wrongpassword"})
        assert r.status_code == 401
    r_blocked = client.post("/api/auth/login", json={"email": "nobody@supplymate.id", "password": "wrongpassword"})
    assert r_blocked.status_code == 429
    login_limiter.reset()


def test_production_jwt_secret_validation():
    for bad in ("", "dev-only-change-me", "ganti-dengan-secret-acak", "short-secret"):
        s = Settings(app_env="production", jwt_secret=bad)
        with pytest.raises(RuntimeError):
            s.validate_production_secrets()

    strong = Settings(app_env="production", jwt_secret="a" * 48)
    strong.validate_production_secrets()  # tidak error


def test_health_endpoint():
    client = TestClient(app)
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"
