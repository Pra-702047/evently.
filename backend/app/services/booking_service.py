from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.models.booking import Booking
from app.repositories.booking_repository import BookingRepository
from app.repositories.event_repository import EventRepository


def _ensure_utc(value: datetime) -> datetime:
    """SQLite may return naive datetimes; interpret stored timestamps as UTC."""
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


class BookingService:
    """Transactional booking and cancellation workflows."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.bookings = BookingRepository(db)
        self.events = EventRepository(db)

    def book_tickets(self, *, user_id: int, event_id: int, tickets: int) -> Booking:
        now = datetime.now(UTC)
        reserved = self.events.reserve_seats_atomic(event_id, tickets, now)
        if reserved == 0:
            self.db.rollback()
            event = self.events.get_by_id(event_id)
            if event is None:
                raise NotFoundError("Event not found")
            if _ensure_utc(event.starts_at) <= now:
                raise ConflictError("This event has already started")
            raise ConflictError("Not enough seats available")

        event = self.events.get_by_id(event_id)
        if event is None:  # pragma: no cover - defensive guard
            self.db.rollback()
            raise NotFoundError("Event not found")

        unit_price = event.ticket_price
        booking = Booking(
            user_id=user_id,
            event_id=event_id,
            tickets=tickets,
            unit_price=unit_price,
            total_price=unit_price * tickets,
            status="confirmed",
        )
        self.bookings.add(booking)
        self.db.commit()
        created = self.bookings.get_by_id(booking.id)
        return created if created is not None else booking

    def list_user_bookings(
        self, *, user_id: int, limit: int = 50, offset: int = 0
    ) -> tuple[list[Booking], int]:
        return self.bookings.list_for_user(user_id, limit=limit, offset=offset)

    def cancel_booking(self, *, user_id: int, booking_id: int) -> Booking:
        booking = self.bookings.get_by_id(booking_id)
        if booking is None:
            raise NotFoundError("Booking not found")
        if booking.user_id != user_id:
            raise ForbiddenError("You cannot cancel another user's booking")
        if booking.status == "cancelled":
            raise ConflictError("Booking is already cancelled")

        event = self.events.get_by_id(booking.event_id)
        if event is None:  # pragma: no cover - FK prevents orphan bookings
            raise NotFoundError("Event not found")

        now = datetime.now(UTC)
        if _ensure_utc(event.starts_at) <= now:
            raise ConflictError("Booking cannot be cancelled after the event starts")

        transitioned = self.bookings.mark_cancelled_atomic(booking_id, user_id, now)
        if transitioned == 0:
            self.db.rollback()
            raise ConflictError("Booking is already cancelled")

        self.events.release_seats_atomic(event.id, booking.tickets)
        self.db.commit()
        self.db.expire(booking)
        updated = self.bookings.get_by_id(booking_id)
        return updated if updated is not None else booking
