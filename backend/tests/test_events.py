from datetime import UTC, datetime, timedelta, timezone

from tests.conftest import register_admin, register_user


def event_payload(**overrides):
    payload = {
        "event_code": "ROCK-2027",
        "name": "Nagpur Rock Night",
        "venue": "Mankapur Stadium",
        "category": "concert",
        "starts_at": (datetime.now(UTC) + timedelta(days=30)).isoformat(),
        "ticket_price": "499.00",
        "seats_available": 100,
    }
    payload.update(overrides)
    return payload


def test_non_admin_cannot_create_update_delete_or_add_seats(client):
    admin = register_admin(client)
    user = register_user(client)
    user_headers = {"Authorization": f"Bearer {user}"}
    admin_headers = {"Authorization": f"Bearer {admin}"}

    assert client.post("/api/events", json=event_payload(), headers=user_headers).status_code == 403

    event_id = client.post("/api/events", json=event_payload(), headers=admin_headers).json()["id"]
    assert (
        client.put(
            f"/api/events/{event_id}", json={"name": "Hack"}, headers=user_headers
        ).status_code
        == 403
    )
    assert client.delete(f"/api/events/{event_id}", headers=user_headers).status_code == 403
    assert (
        client.post(
            f"/api/events/{event_id}/add-seats", json={"seats": 10}, headers=user_headers
        ).status_code
        == 403
    )
    assert client.get("/api/admin/events", headers=user_headers).status_code == 403


def test_admin_can_create_event_with_normalized_code_and_total_seats(client):
    token = register_admin(client)
    response = client.post(
        "/api/events",
        json=event_payload(event_code="  rock-2027 "),
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 201
    data = response.json()
    assert data["event_code"] == "ROCK-2027"
    assert data["total_seats"] == 100
    assert data["seats_available"] == 100


def test_create_event_rejects_naive_datetime_and_normalizes_offset_to_utc(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}

    naive = client.post(
        "/api/events",
        json=event_payload(starts_at="2028-05-01T18:00:00"),
        headers=headers,
    )
    assert naive.status_code == 422

    ist = timezone(timedelta(hours=5, minutes=30))
    aware_ist = datetime(2028, 5, 1, 18, 0, tzinfo=ist).isoformat()
    created = client.post(
        "/api/events",
        json=event_payload(event_code="IST-2028", starts_at=aware_ist),
        headers=headers,
    )
    assert created.status_code == 201
    assert created.json()["starts_at"].endswith("Z") or "+00:00" in created.json()["starts_at"]


def test_event_code_must_be_unique_case_insensitively(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    assert client.post("/api/events", json=event_payload(), headers=headers).status_code == 201
    response = client.post(
        "/api/events",
        json=event_payload(event_code="rock-2027", name="Another Concert"),
        headers=headers,
    )
    assert response.status_code == 409


def test_event_discovery_endpoints_require_authentication(client):
    assert client.get("/api/events").status_code == 401
    assert client.get("/api/events/search").status_code == 401
    assert client.get("/api/events/1").status_code == 401

    user_token = register_user(client, "reader@example.com")
    user_headers = {"Authorization": f"Bearer {user_token}"}
    assert client.get("/api/events", headers=user_headers).status_code == 200
    assert client.get("/api/events/search", headers=user_headers).status_code == 200


def test_get_event_by_id_and_404(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    event_id = client.post("/api/events", json=event_payload(), headers=headers).json()["id"]

    detail = client.get(f"/api/events/{event_id}", headers=headers)
    assert detail.status_code == 200
    assert detail.json()["event_code"] == "ROCK-2027"

    assert client.get("/api/events/99999", headers=headers).status_code == 404


def test_event_list_contains_only_upcoming_events_and_supports_pagination(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    now = datetime.now(UTC)
    client.post(
        "/api/events",
        json=event_payload(event_code="EVT-1", starts_at=(now + timedelta(days=5)).isoformat()),
        headers=headers,
    )
    client.post(
        "/api/events",
        json=event_payload(event_code="EVT-2", starts_at=(now + timedelta(days=10)).isoformat()),
        headers=headers,
    )
    client.post(
        "/api/events",
        json=event_payload(event_code="OLD-2020", starts_at=(now - timedelta(days=1)).isoformat()),
        headers=headers,
    )

    response = client.get("/api/events", params={"limit": 1, "offset": 1}, headers=headers)
    assert response.status_code == 200
    assert response.headers.get("x-total-count") == "2"
    assert [event["event_code"] for event in response.json()] == ["EVT-2"]

    admin_list = client.get("/api/admin/events", headers=headers)
    assert admin_list.status_code == 200
    assert admin_list.headers.get("x-total-count") == "3"
    assert len(admin_list.json()) == 3


def test_event_search_filters_by_name_venue_category_dates_and_price(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    now = datetime.now(UTC)
    client.post(
        "/api/events",
        json=event_payload(
            event_code="ROCK-2027",
            name="100% Rock Night",
            venue="Mankapur Stadium",
            starts_at=(now + timedelta(days=10)).isoformat(),
        ),
        headers=headers,
    )
    client.post(
        "/api/events",
        json=event_payload(
            event_code="TECH-2027",
            name="Tech Summit",
            venue="Convention Centre",
            category="conference",
            ticket_price="1200.00",
            starts_at=(now + timedelta(days=30)).isoformat(),
        ),
        headers=headers,
    )

    by_search = client.get(
        "/api/events/search",
        params={"name": "Tech", "category": "conference", "min_price": 1000, "max_price": 1500},
        headers=headers,
    )
    assert by_search.status_code == 200
    assert [item["event_code"] for item in by_search.json()] == ["TECH-2027"]

    by_venue = client.get("/api/events/search", params={"venue": "Convention"}, headers=headers)
    assert [item["event_code"] for item in by_venue.json()] == ["TECH-2027"]

    by_date = client.get(
        "/api/events/search",
        params={
            "date_from": (now + timedelta(days=20)).isoformat(),
            "date_to": (now + timedelta(days=40)).isoformat(),
        },
        headers=headers,
    )
    assert [item["event_code"] for item in by_date.json()] == ["TECH-2027"]

    # Escapes SQL LIKE wildcards so '%' doesn't match unrelated names
    literal_percent = client.get("/api/events/search", params={"name": "%"}, headers=headers)
    assert [item["event_code"] for item in literal_percent.json()] == ["ROCK-2027"]

    # Invalid range validation
    assert (
        client.get(
            "/api/events/search", params={"min_price": 500, "max_price": 100}, headers=headers
        ).status_code
        == 422
    )
    assert (
        client.get(
            "/api/events/search",
            params={
                "date_from": (now + timedelta(days=10)).isoformat(),
                "date_to": (now + timedelta(days=5)).isoformat(),
            },
            headers=headers,
        ).status_code
        == 422
    )


def test_admin_can_add_seats_and_rejects_invalid_quantity_or_missing_event(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    event_id = client.post("/api/events", json=event_payload(), headers=headers).json()["id"]

    response = client.post(f"/api/events/{event_id}/add-seats", json={"seats": 50}, headers=headers)
    assert response.status_code == 200
    assert response.json()["seats_available"] == 150
    assert response.json()["total_seats"] == 150

    assert (
        client.post(
            f"/api/events/{event_id}/add-seats", json={"seats": 0}, headers=headers
        ).status_code
        == 422
    )
    assert (
        client.post("/api/events/99999/add-seats", json={"seats": 10}, headers=headers).status_code
        == 404
    )


def test_admin_can_update_and_delete_event_and_handles_missing(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    event_id = client.post("/api/events", json=event_payload(), headers=headers).json()["id"]

    updated = client.put(
        f"/api/events/{event_id}", json={"name": "Updated Rock Night"}, headers=headers
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Updated Rock Night"

    assert (
        client.put("/api/events/99999", json={"name": "Missing"}, headers=headers).status_code
        == 404
    )
    assert client.delete("/api/events/99999", headers=headers).status_code == 404
    assert (
        client.put(
            f"/api/events/{event_id}",
            json={"event_code": "   ", "name": "   "},
            headers=headers,
        ).status_code
        == 422
    )
    assert (
        client.put(
            f"/api/events/{event_id}",
            json={"total_seats": 50, "seats_available": 10},
            headers=headers,
        ).status_code
        == 409
    )

    deleted = client.delete(f"/api/events/{event_id}", headers=headers)
    assert deleted.status_code == 204
    assert client.delete(f"/api/events/{event_id}", headers=headers).status_code == 404


def test_updating_event_to_duplicate_code_is_rejected(client):
    token = register_admin(client)
    headers = {"Authorization": f"Bearer {token}"}
    first = client.post("/api/events", json=event_payload(), headers=headers).json()
    second = client.post(
        "/api/events", json=event_payload(event_code="JAZZ-2027"), headers=headers
    ).json()
    response = client.put(
        f"/api/events/{second['id']}", json={"event_code": first["event_code"]}, headers=headers
    )
    assert response.status_code == 409


def test_admin_cannot_reduce_total_seats_below_confirmed_bookings(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    admin_headers = {"Authorization": f"Bearer {admin}"}
    event_id = client.post("/api/events", json=event_payload(), headers=admin_headers).json()["id"]
    client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 4},
        headers={"Authorization": f"Bearer {buyer}"},
    )

    rejected = client.put(f"/api/events/{event_id}", json={"total_seats": 3}, headers=admin_headers)
    assert rejected.status_code == 409

    # Remaining available seats can be reduced to 0 without conflicting with the 4 already sold.
    adjusted = client.put(
        f"/api/events/{event_id}", json={"seats_available": 0}, headers=admin_headers
    )
    assert adjusted.status_code == 200
    assert adjusted.json()["seats_available"] == 0
    assert adjusted.json()["total_seats"] == 4


def test_admin_cannot_delete_event_with_booking_history(client):
    admin = register_admin(client)
    buyer = register_user(client, "buyer@example.com")
    headers = {"Authorization": f"Bearer {admin}"}
    event_id = client.post("/api/events", json=event_payload(), headers=headers).json()["id"]
    client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 1},
        headers={"Authorization": f"Bearer {buyer}"},
    )
    response = client.delete(f"/api/events/{event_id}", headers=headers)
    assert response.status_code == 409
