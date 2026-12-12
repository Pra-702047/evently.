from datetime import datetime, timedelta, timezone

from tests.conftest import register_admin, register_user


def event_payload(**overrides):
    payload = {
        "event_code": "ROCK-2027",
        "name": "Nagpur Rock Night",
        "venue": "Mankapur Stadium",
        "category": "concert",
        "starts_at": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        "ticket_price": "499.00",
        "seats_available": 100,
    }
    payload.update(overrides)
    return payload


def test_non_admin_cannot_create_event(client):
    token = register_user(client)
    response = client.post("/api/events", json=event_payload(), headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 403


def test_admin_can_create_event(client):
    token = register_admin(client)
    response = client.post("/api/events", json=event_payload(), headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 201
    assert response.json()["event_code"] == "ROCK-2027"


def test_event_code_must_be_unique(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    assert client.post("/api/events", json=event_payload(), headers=headers).status_code == 201
    response = client.post("/api/events", json=event_payload(name="Another Concert"), headers=headers)
    assert response.status_code == 409


def test_event_list_contains_only_upcoming_events(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    client.post("/api/events", json=event_payload(), headers=headers)
    client.post("/api/events", json=event_payload(event_code="OLD-2020", starts_at=(datetime.now(timezone.utc) - timedelta(days=1)).isoformat()), headers=headers)
    response = client.get("/api/events")
    assert response.status_code == 200
    assert [event["event_code"] for event in response.json()] == ["ROCK-2027"]


def test_event_search_filters_by_name_venue_category_and_price(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    client.post("/api/events", json=event_payload(), headers=headers)
    client.post("/api/events", json=event_payload(event_code="TECH-2027", name="Tech Summit", venue="Convention Centre", category="conference", ticket_price="1200.00"), headers=headers)
    response = client.get("/api/events/search", params={"name": "Tech", "category": "conference", "min_price": 1000, "max_price": 1500})
    assert response.status_code == 200
    assert [item["event_code"] for item in response.json()] == ["TECH-2027"]


def test_admin_can_add_seats(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    event_id = client.post("/api/events", json=event_payload(), headers=headers).json()["id"]
    response = client.post(f"/api/events/{event_id}/add-seats", json={"seats": 50}, headers=headers)
    assert response.status_code == 200
    assert response.json()["seats_available"] == 150


def test_admin_can_update_and_delete_event(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    event_id = client.post("/api/events", json=event_payload(), headers=headers).json()["id"]
    updated = client.put(f"/api/events/{event_id}", json={"name": "Updated Rock Night"}, headers=headers)
    assert updated.status_code == 200
    assert updated.json()["name"] == "Updated Rock Night"
    deleted = client.delete(f"/api/events/{event_id}", headers=headers)
    assert deleted.status_code == 204


def test_updating_event_to_duplicate_code_is_rejected(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    first = client.post("/api/events", json=event_payload(), headers=headers).json()
    second = client.post("/api/events", json=event_payload(event_code="JAZZ-2027"), headers=headers).json()
    response = client.put(f"/api/events/{second['id']}", json={"event_code": first["event_code"]}, headers=headers)
    assert response.status_code == 409


def test_admin_cannot_reduce_seats_below_confirmed_bookings(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    admin_headers = {"Authorization": f"Bearer {admin}"}
    event_id = client.post("/api/events", json=event_payload(), headers=admin_headers).json()["id"]
    client.post(f"/api/events/{event_id}/book", json={"tickets": 4}, headers={"Authorization": f"Bearer {buyer}"})
    response = client.put(f"/api/events/{event_id}", json={"seats_available": 3}, headers=admin_headers)
    assert response.status_code == 409
    assert client.get("/api/events").json()[0]["seats_available"] == 96


def test_admin_cannot_delete_event_with_booking_history(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    headers = {"Authorization": f"Bearer {admin}"}
    event_id = client.post("/api/events", json=event_payload(), headers=headers).json()["id"]
    client.post(f"/api/events/{event_id}/book", json={"tickets": 1}, headers={"Authorization": f"Bearer {buyer}"})
    response = client.delete(f"/api/events/{event_id}", headers=headers)
    assert response.status_code == 409
