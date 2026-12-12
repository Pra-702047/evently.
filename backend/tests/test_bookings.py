from datetime import UTC, datetime, timedelta

import pytest

from tests.conftest import register_admin, register_user
from tests.test_events import event_payload


def create_event(client, admin_token, **overrides):
    response = client.post(
        "/api/events",
        json=event_payload(**overrides),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_booking_reduces_available_seats_and_records_prices(client):
    admin = register_admin(client)
    user = register_user(client, "buyer@example.com")
    headers = {"Authorization": f"Bearer {user}"}
    event_id = create_event(client, admin)
    response = client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 2},
        headers=headers,
    )
    assert response.status_code == 201
    data = response.json()
    assert data["tickets"] == 2
    assert data["unit_price"] == "499.00"
    assert data["total_price"] == "998.00"
    assert data["event"]["event_code"] == "ROCK-2027"
    event = client.get(f"/api/events/{event_id}", headers=headers).json()
    assert event["seats_available"] == 98


@pytest.mark.parametrize("bad_tickets", [0, -1, "two", 1.5])
def test_booking_rejects_invalid_ticket_quantities(client, bad_tickets):
    admin = register_admin(client)
    user = register_user(client, "buyer@example.com")
    headers = {"Authorization": f"Bearer {user}"}
    event_id = create_event(client, admin)
    response = client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": bad_tickets},
        headers=headers,
    )
    assert response.status_code == 422
    assert client.get(f"/api/events/{event_id}", headers=headers).json()["seats_available"] == 100


def test_booking_rejects_sold_out_insufficient_inventory_past_and_missing_event(client):
    admin = register_admin(client)
    user = register_user(client, "buyer@example.com")
    headers = {"Authorization": f"Bearer {user}"}

    sold_out_id = create_event(client, admin, event_code="SOLD-2027", seats_available=0)
    assert (
        client.post(
            f"/api/events/{sold_out_id}/book", json={"tickets": 1}, headers=headers
        ).status_code
        == 409
    )

    one_left_id = create_event(client, admin, event_code="ONE-2027", seats_available=1)
    assert (
        client.post(
            f"/api/events/{one_left_id}/book", json={"tickets": 2}, headers=headers
        ).status_code
        == 409
    )
    assert client.get(f"/api/events/{one_left_id}", headers=headers).json()["seats_available"] == 1

    past_id = create_event(
        client,
        admin,
        event_code="PAST-2020",
        starts_at=(datetime.now(UTC) - timedelta(days=1)).isoformat(),
    )
    assert (
        client.post(f"/api/events/{past_id}/book", json={"tickets": 1}, headers=headers).status_code
        == 409
    )

    assert (
        client.post("/api/events/99999/book", json={"tickets": 1}, headers=headers).status_code
        == 404
    )


def test_booking_cancellation_restores_seats_sets_timestamp_and_cannot_repeat(client):
    admin = register_admin(client)
    user = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin)
    booking = client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 3},
        headers={"Authorization": f"Bearer {user}"},
    ).json()
    headers = {"Authorization": f"Bearer {user}"}
    cancelled = client.post(f"/api/bookings/{booking['id']}/cancel", headers=headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert cancelled.json()["cancelled_at"] is not None
    assert client.get(f"/api/events/{event_id}", headers=headers).json()["seats_available"] == 100
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=headers).status_code == 409
    assert client.post("/api/bookings/99999/cancel", headers=headers).status_code == 404


def test_user_cannot_cancel_another_users_booking(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    other = register_user(client, "other@example.com")
    event_id = create_event(client, admin)
    booking = client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 1},
        headers={"Authorization": f"Bearer {buyer}"},
    ).json()
    response = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {other}"},
    )
    assert response.status_code == 403


def test_user_booking_history_is_isolated_paginated_and_preserves_event_info(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    other = register_user(client, "other@example.com")
    e1 = create_event(client, admin, event_code="EVT-1")
    e2 = create_event(client, admin, event_code="EVT-2")

    buyer_headers = {"Authorization": f"Bearer {buyer}"}
    client.post(f"/api/events/{e1}/book", json={"tickets": 1}, headers=buyer_headers)
    client.post(f"/api/events/{e2}/book", json={"tickets": 2}, headers=buyer_headers)

    other_res = client.get("/api/bookings/me", headers={"Authorization": f"Bearer {other}"})
    assert other_res.status_code == 200
    assert other_res.json() == []
    assert other_res.headers.get("x-total-count") == "0"

    buyer_res = client.get(
        "/api/bookings/me", params={"limit": 1, "offset": 0}, headers=buyer_headers
    )
    assert buyer_res.status_code == 200
    assert buyer_res.headers.get("x-total-count") == "2"
    assert len(buyer_res.json()) == 1
    assert buyer_res.json()[0]["event"]["event_code"] == "EVT-2"


def test_booking_and_cancellation_require_authentication(client):
    admin = register_admin(client)
    event_id = create_event(client, admin)
    assert client.post(f"/api/events/{event_id}/book", json={"tickets": 1}).status_code == 401
    assert client.get("/api/bookings/me").status_code == 401
    assert client.post("/api/bookings/1/cancel").status_code == 401


def test_cannot_cancel_booking_after_event_starts(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin)
    booking = client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 1},
        headers={"Authorization": f"Bearer {buyer}"},
    ).json()

    from app.core.database import get_db
    from app.main import app
    from app.models.event import Event

    db_generator = app.dependency_overrides[get_db]()
    db = next(db_generator)
    event = db.get(Event, event_id)
    event.starts_at = datetime.now(UTC) - timedelta(minutes=1)
    db.commit()
    db_generator.close()

    response = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {buyer}"},
    )
    assert response.status_code == 409


def test_booking_total_preserves_price_at_booking_time_in_history(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    event_id = create_event(client, admin)
    client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 2},
        headers={"Authorization": f"Bearer {buyer}"},
    )

    client.put(
        f"/api/events/{event_id}",
        json={"ticket_price": "999.00"},
        headers={"Authorization": f"Bearer {admin}"},
    )

    history = client.get("/api/bookings/me", headers={"Authorization": f"Bearer {buyer}"}).json()
    assert history[0]["unit_price"] == "499.00"
    assert history[0]["total_price"] == "998.00"
