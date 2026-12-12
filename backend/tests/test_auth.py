from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402

c = TestClient(app)
REG = dict(name="Budi", email="budi@x.id", password="rahasia123", business_name="Warung Budi")


def test_register_login_me_and_guard():
    r = c.post("/api/auth/register", json=REG); assert r.status_code == 201
    assert c.post("/api/auth/register", json=REG).status_code == 409
    assert c.post("/api/auth/login", json={"email": REG["email"], "password": "salah-salah"}).status_code == 401
    tok = c.post("/api/auth/login", json={"email": REG["email"], "password": REG["password"]}).json()["access_token"]
    me = c.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"}).json()
    assert me["business"]["business_name"] == "Warung Budi" and me["can_approve"] is True
    assert c.get("/api/auth/me").status_code == 401
    assert c.get("/api/auth/me", headers={"Authorization": "Bearer palsu"}).status_code == 401
