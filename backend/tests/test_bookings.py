from datetime import datetime, timedelta, timezone

from tests.conftest import register_admin, register_user
from tests.test_events import event_payload


def create_event(client, admin_token, **overrides):
    response = client.post("/api/events", json=event_payload(**overrides), headers={"Authorization": f"Bearer {admin_token}"})
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_booking_reduces_available_seats_and_records_total(client):
    admin = register_admin(client)
    user = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin)
    response = client.post(f"/api/events/{event_id}/book", json={"tickets": 2}, headers={"Authorization": f"Bearer {user}"})
    assert response.status_code == 201
    assert response.json()["tickets"] == 2
    assert response.json()["total_price"] == "998.00"
    event = client.get("/api/events").json()[0]
    assert event["seats_available"] == 98


def test_booking_rejects_zero_tickets_without_changing_seats(client):
    admin = register_admin(client)
    user = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin)
    response = client.post(f"/api/events/{event_id}/book", json={"tickets": 0}, headers={"Authorization": f"Bearer {user}"})
    assert response.status_code == 422
    assert client.get("/api/events").json()[0]["seats_available"] == 100


def test_booking_rejects_more_tickets_than_available(client):
    admin = register_admin(client)
    user = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin, seats_available=1)
    response = client.post(f"/api/events/{event_id}/book", json={"tickets": 2}, headers={"Authorization": f"Bearer {user}"})
    assert response.status_code == 409
    assert client.get("/api/events").json()[0]["seats_available"] == 1


def test_booking_rejects_past_event(client):
    admin = register_admin(client)
    user = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin, starts_at=(datetime.now(timezone.utc) - timedelta(days=1)).isoformat())
    response = client.post(f"/api/events/{event_id}/book", json={"tickets": 1}, headers={"Authorization": f"Bearer {user}"})
    assert response.status_code == 409


def test_booking_cancellation_restores_seats_and_cannot_repeat(client):
    admin = register_admin(client)
    user = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin)
    booking = client.post(f"/api/events/{event_id}/book", json={"tickets": 3}, headers={"Authorization": f"Bearer {user}"}).json()
    headers = {"Authorization": f"Bearer {user}"}
    cancelled = client.post(f"/api/bookings/{booking['id']}/cancel", headers=headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert client.get("/api/events").json()[0]["seats_available"] == 100
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=headers).status_code == 409


def test_user_cannot_cancel_another_users_booking(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    other = register_user(client, "other@example.com")
    event_id = create_event(client, admin)
    booking = client.post(f"/api/events/{event_id}/book", json={"tickets": 1}, headers={"Authorization": f"Bearer {buyer}"}).json()
    response = client.post(f"/api/bookings/{booking['id']}/cancel", headers={"Authorization": f"Bearer {other}"})
    assert response.status_code == 403


def test_user_can_list_only_own_bookings(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    other = register_user(client, "other@example.com")
    event_id = create_event(client, admin)
    client.post(f"/api/events/{event_id}/book", json={"tickets": 1}, headers={"Authorization": f"Bearer {buyer}"})
    response = client.get("/api/bookings/me", headers={"Authorization": f"Bearer {other}"})
    assert response.status_code == 200
    assert response.json() == []


def test_booking_requires_authentication(client):
    admin = register_admin(client)
    event_id = create_event(client, admin)
    response = client.post(f"/api/events/{event_id}/book", json={"tickets": 1})
    assert response.status_code == 401


def test_cannot_cancel_booking_after_event_starts(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin)
    booking = client.post(f"/api/events/{event_id}/book", json={"tickets": 1}, headers={"Authorization": f"Bearer {buyer}"}).json()
    from app.models.event import Event
    from app.core.database import get_db
    db_generator = __import__('app.main', fromlist=['app']).app.dependency_overrides[get_db]()
    db = next(db_generator)
    event = db.get(Event, event_id)
    event.starts_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()
    db_generator.close()
    response = client.post(f"/api/bookings/{booking['id']}/cancel", headers={"Authorization": f"Bearer {buyer}"})
    assert response.status_code == 409


def test_booking_total_uses_price_at_booking_time(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin)
    booking = client.post(f"/api/events/{event_id}/book", json={"tickets": 2}, headers={"Authorization": f"Bearer {buyer}"}).json()
    from app.models.event import Event
    from app.core.database import get_db
    from app.main import app
    db_generator = app.dependency_overrides[get_db]()
    db = next(db_generator)
    event = db.get(Event, event_id)
    event.ticket_price = 999
    db.commit()
    db_generator.close()
    assert booking["total_price"] == "998.00"


def test_cancelled_booking_does_not_count_towards_confirmed_inventory(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin)
    booking = client.post(f"/api/events/{event_id}/book", json={"tickets": 5}, headers={"Authorization": f"Bearer {buyer}"}).json()
    client.post(f"/api/bookings/{booking['id']}/cancel", headers={"Authorization": f"Bearer {buyer}"})
    event = client.get("/api/events").json()[0]
    assert event["seats_available"] == 100
