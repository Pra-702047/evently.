import os
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from alembic.config import Config
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from alembic import command
from app.core.exceptions import ConflictError
from app.core.security import hash_password
from app.models import Booking, Event, User
from app.services.booking_service import BookingService


def _get_postgres_url() -> str | None:
    url = os.getenv("POSTGRES_TEST_URL") or os.getenv("DATABASE_URL", "")
    if url.startswith("postgresql"):
        return url
    return None


@pytest.fixture()
def pg_session_factory():
    url = _get_postgres_url()
    if not url:
        pytest.skip("Set POSTGRES_TEST_URL (or postgresql DATABASE_URL) to run PostgreSQL tests")

    backend_dir = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", url)

    command.downgrade(alembic_cfg, "base")
    command.upgrade(alembic_cfg, "head")
    command.check(alembic_cfg)

    engine = create_engine(url, pool_pre_ping=True, pool_size=12, max_overflow=8)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    try:
        yield factory
    finally:
        engine.dispose()
        command.downgrade(alembic_cfg, "base")


@pytest.mark.postgres
def test_postgres_check_constraint_rejects_negative_seats(pg_session_factory):
    with pg_session_factory() as db:
        ev = Event(
            event_code="PG-NEG",
            name="PG Check Test",
            venue="Auditorium",
            category="theatre",
            starts_at=datetime.now(UTC) + timedelta(days=5),
            ticket_price=Decimal("100.00"),
            total_seats=10,
            seats_available=-1,
        )
        db.add(ev)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()


@pytest.mark.postgres
def test_postgres_concurrent_bookings_and_cancellations(pg_session_factory):
    with pg_session_factory() as db:
        user = User(email="pgbuyer@example.com", hashed_password=hash_password("StrongPass123"))
        ev = Event(
            event_code="PG-CONC",
            name="PG Concurrent Live",
            venue="Grand Hall",
            category="concert",
            starts_at=datetime.now(UTC) + timedelta(days=15),
            ticket_price=Decimal("350.00"),
            total_seats=4,
            seats_available=4,
        )
        db.add_all([user, ev])
        db.commit()
        user_id, event_id = user.id, ev.id

    def attempt_book() -> str:
        with pg_session_factory() as db:
            try:
                BookingService(db).book_tickets(user_id=user_id, event_id=event_id, tickets=1)
                return "ok"
            except ConflictError:
                return "conflict"

    with ThreadPoolExecutor(max_workers=10) as pool:
        book_results = list(pool.map(lambda _: attempt_book(), range(10)))

    assert book_results.count("ok") == 4
    assert book_results.count("conflict") == 6

    with pg_session_factory() as db:
        first_booking = db.scalar(select(Booking).where(Booking.event_id == event_id).limit(1))
        assert first_booking is not None
        booking_id = first_booking.id

    def attempt_cancel() -> str:
        with pg_session_factory() as db:
            try:
                BookingService(db).cancel_booking(user_id=user_id, booking_id=booking_id)
                return "ok"
            except ConflictError:
                return "conflict"

    with ThreadPoolExecutor(max_workers=6) as pool:
        cancel_results = list(pool.map(lambda _: attempt_cancel(), range(6)))

    assert cancel_results.count("ok") == 1
    assert cancel_results.count("conflict") == 5

    with pg_session_factory() as db:
        refreshed = db.get(Event, event_id)
        assert refreshed is not None
        assert refreshed.seats_available == 1
