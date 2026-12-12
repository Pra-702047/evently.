def test_register_user_returns_created_user_without_password(client):
    response = client.post("/api/auth/register", json={"email": "person@example.com", "password": "StrongPass123"})
    assert response.status_code == 201
    assert response.json()["email"] == "person@example.com"
    assert "password" not in response.json()
    assert "hashed_password" not in response.json()


def test_register_rejects_duplicate_email(client):
    payload = {"email": "person@example.com", "password": "StrongPass123"}
    assert client.post("/api/auth/register", json=payload).status_code == 201
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 409


def test_login_returns_bearer_token(client):
    payload = {"email": "person@example.com", "password": "StrongPass123"}
    client.post("/api/auth/register", json=payload)
    response = client.post("/api/auth/login", json=payload)
    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"
    assert response.json()["access_token"]


def test_login_rejects_incorrect_password(client):
    client.post("/api/auth/register", json={"email": "person@example.com", "password": "StrongPass123"})
    response = client.post("/api/auth/login", json={"email": "person@example.com", "password": "WrongPass123"})
    assert response.status_code == 401
