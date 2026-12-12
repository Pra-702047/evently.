from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.main import app


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def register_user(
    client: TestClient, email: str = "user@example.com", password: str = "StrongPass123"
) -> str:
    response = client.post("/api/auth/register", json={"email": email, "password": password})
    assert response.status_code == 201, response.text
    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200, login.text
    return login.json()["access_token"]


def register_admin(client: TestClient) -> str:
    # Tests promote the first user through a test-only database fixture/helper once
    # the user model is implemented; production registration never accepts a role.
    token = register_user(client, "admin@example.com")
    from app.core.database import get_db
    from app.models.user import User

    db_generator = app.dependency_overrides[get_db]()
    db = next(db_generator)
    user = db.query(User).filter_by(email="admin@example.com").one()
    user.role = "admin"
    db.commit()
    db_generator.close()
    return token
