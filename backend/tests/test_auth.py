from datetime import UTC, datetime, timedelta

import jwt
import pytest

from tests.conftest import register_user


def test_health_endpoint_returns_ok(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_cors_allows_configured_frontend_origin(client):
    response = client.options(
        "/api/events",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_production_settings_reject_insecure_defaults():
    from app.core.config import Settings

    with pytest.raises(ValueError, match="JWT_SECRET_KEY"):
        Settings(
            environment="production",
            database_url="postgresql+psycopg://user:pass@localhost:5432/db",
            jwt_secret_key="local-development-secret-change-before-deploy",
        )

    with pytest.raises(ValueError, match="DATABASE_URL"):
        Settings(
            environment="production",
            database_url="sqlite:///./event_booking.db",
            jwt_secret_key="a-very-long-and-random-production-secret-key-value",
        )


def test_register_user_returns_created_user_without_password(client):
    response = client.post(
        "/api/auth/register",
        json={"email": "person@example.com", "password": "StrongPass123"},
    )
    assert response.status_code == 201
    data = response.json()
    assert data["email"] == "person@example.com"
    assert data["role"] == "user"
    assert "password" not in data
    assert "hashed_password" not in data


def test_register_rejects_duplicate_email_case_insensitive(client):
    assert (
        client.post(
            "/api/auth/register",
            json={"email": "Person@Example.com", "password": "StrongPass123"},
        ).status_code
        == 201
    )
    response = client.post(
        "/api/auth/register",
        json={"email": "person@example.com", "password": "StrongPass123"},
    )
    assert response.status_code == 409


@pytest.mark.parametrize(
    ("email", "password"),
    [
        ("not-an-email", "StrongPass123"),
        ("person@example.com", "short"),
        ("person@example.com", "        "),
    ],
)
def test_register_rejects_invalid_email_or_weak_password(client, email, password):
    response = client.post("/api/auth/register", json={"email": email, "password": password})
    assert response.status_code == 422


def test_register_rejects_role_escalation_attempt(client):
    response = client.post(
        "/api/auth/register",
        json={"email": "attacker@example.com", "password": "StrongPass123", "role": "admin"},
    )
    assert response.status_code == 422


def test_login_returns_bearer_token(client):
    payload = {"email": "person@example.com", "password": "StrongPass123"}
    client.post("/api/auth/register", json=payload)
    response = client.post("/api/auth/login", json=payload)
    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"
    assert response.json()["access_token"]


def test_login_rejects_incorrect_password_and_unknown_email(client):
    client.post(
        "/api/auth/register",
        json={"email": "person@example.com", "password": "StrongPass123"},
    )
    wrong_pass = client.post(
        "/api/auth/login",
        json={"email": "person@example.com", "password": "WrongPass123"},
    )
    assert wrong_pass.status_code == 401

    unknown_user = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "StrongPass123"},
    )
    assert unknown_user.status_code == 401


def test_auth_me_returns_profile_and_rejects_missing_invalid_or_expired_token(client):
    assert client.get("/api/auth/me").status_code == 401
    unauth = client.get("/api/auth/me")
    assert unauth.headers.get("www-authenticate") == "Bearer"

    bad_token = client.get("/api/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"})
    assert bad_token.status_code == 401

    token = register_user(client, "me@example.com")
    profile = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert profile.status_code == 200
    assert profile.json()["email"] == "me@example.com"
    assert profile.json()["role"] == "user"
    assert "hashed_password" not in profile.json()

    from app.core.config import get_settings

    settings = get_settings()
    expired_token = jwt.encode(
        {
            "sub": str(profile.json()["id"]),
            "exp": datetime.now(UTC) - timedelta(minutes=5),
        },
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    expired_resp = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired_resp.status_code == 401

    ghost_token = jwt.encode(
        {"sub": "999999", "exp": datetime.now(UTC) + timedelta(minutes=5)},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    assert (
        client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {ghost_token}"},
        ).status_code
        == 401
    )


def test_promote_user_to_admin_helper(client):
    from app.core.database import get_db
    from app.main import app
    from scripts.make_admin import promote_user_to_admin

    register_user(client, "ops@example.com")
    db_gen = app.dependency_overrides[get_db]()
    db = next(db_gen)
    try:
        promoted = promote_user_to_admin(db, "ops@example.com")
        assert promoted.role == "admin"
        with pytest.raises(ValueError, match="No account found"):
            promote_user_to_admin(db, "missing@example.com")
    finally:
        db_gen.close()
