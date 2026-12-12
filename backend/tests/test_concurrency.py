from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from sqlalchemy import create_engine, select
from sqlalchemy import event as sa_event
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.core.exceptions import ConflictError
from app.core.security import hash_password
from app.models import Booking, Event, User
from app.services.booking_service import BookingService


def _make_concurrent_session_factory(db_path: Path):
    engine = create_engine(
        f"sqlite:///{db_path.as_posix()}",
        connect_args={"check_same_thread": False, "timeout": 30},
    )

    @sa_event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_conn, _):
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA busy_timeout=30000;")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    return engine, sessionmaker(bind=engine, autoflush=False, autocommit=False)


def test_concurrent_bookings_never_oversell_seats(tmp_path: Path):
    engine, session_factory = _make_concurrent_session_factory(tmp_path / "concurrent_book.db")
    try:
        with session_factory() as db:
            user = User(email="buyer@example.com", hashed_password=hash_password("StrongPass123"))
            ev = Event(
                event_code="CONC-BOOK",
                name="Concurrent Concert",
                venue="Main Arena",
                category="concert",
                starts_at=datetime.now(UTC) + timedelta(days=10),
                ticket_price=Decimal("250.00"),
                total_seats=5,
                seats_available=5,
            )
            db.add_all([user, ev])
            db.commit()
            user_id, event_id = user.id, ev.id

        def attempt_book() -> str:
            with session_factory() as db:
                try:
                    BookingService(db).book_tickets(user_id=user_id, event_id=event_id, tickets=1)
                    return "ok"
                except ConflictError:
                    return "conflict"

        with ThreadPoolExecutor(max_workers=10) as pool:
            outcomes = list(pool.map(lambda _: attempt_book(), range(10)))

        assert outcomes.count("ok") == 5
        assert outcomes.count("conflict") == 5

        with session_factory() as db:
            refreshed = db.get(Event, event_id)
            assert refreshed is not None
            assert refreshed.seats_available == 0
            bookings = list(db.scalars(select(Booking).where(Booking.event_id == event_id)).all())
            assert len(bookings) == 5
            assert sum(b.tickets for b in bookings) == 5
    finally:
        engine.dispose()


def test_concurrent_cancellations_restore_seats_exactly_once(tmp_path: Path):
    engine, session_factory = _make_concurrent_session_factory(tmp_path / "concurrent_cancel.db")
    try:
        with session_factory() as db:
            user = User(email="buyer@example.com", hashed_password=hash_password("StrongPass123"))
            ev = Event(
                event_code="CONC-CANCEL",
                name="Cancel Test Event",
                venue="Main Arena",
                category="conference",
                starts_at=datetime.now(UTC) + timedelta(days=10),
                ticket_price=Decimal("500.00"),
                total_seats=10,
                seats_available=10,
            )
            db.add_all([user, ev])
            db.commit()
            user_id, event_id = user.id, ev.id

        with session_factory() as db:
            booking = BookingService(db).book_tickets(user_id=user_id, event_id=event_id, tickets=4)
            booking_id = booking.id

        def attempt_cancel() -> str:
            with session_factory() as db:
                try:
                    BookingService(db).cancel_booking(user_id=user_id, booking_id=booking_id)
                    return "ok"
                except ConflictError:
                    return "conflict"

        with ThreadPoolExecutor(max_workers=6) as pool:
            outcomes = list(pool.map(lambda _: attempt_cancel(), range(6)))

        assert outcomes.count("ok") == 1
        assert outcomes.count("conflict") == 5

        with session_factory() as db:
            refreshed = db.get(Event, event_id)
            assert refreshed is not None
            assert refreshed.seats_available == 10
            updated_booking = db.get(Booking, booking_id)
            assert updated_booking is not None
            assert updated_booking.status == "cancelled"
    finally:
        engine.dispose()
