from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.event import Event


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class EventRepository:
    """Data-access layer for Event queries and atomic inventory updates."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, event_id: int) -> Event | None:
        return self.db.get(Event, event_id)

    def add(self, event: Event) -> Event:
        self.db.add(event)
        return event

    def delete(self, event: Event) -> None:
        self.db.delete(event)

    def list_upcoming(self, *, limit: int, offset: int) -> tuple[list[Event], int]:
        now = datetime.now(UTC)
        base = select(Event).where(Event.starts_at > now)
        total = self.db.scalar(select(func.count()).select_from(base.subquery())) or 0
        items = list(
            self.db.scalars(base.order_by(Event.starts_at.asc()).limit(limit).offset(offset)).all()
        )
        return items, total

    def list_all(self, *, limit: int, offset: int) -> tuple[list[Event], int]:
        total = self.db.scalar(select(func.count(Event.id))) or 0
        items = list(
            self.db.scalars(
                select(Event).order_by(Event.starts_at.desc()).limit(limit).offset(offset)
            ).all()
        )
        return items, total

    def search_upcoming(
        self,
        *,
        name: str | None = None,
        venue: str | None = None,
        category: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
        min_price: Decimal | None = None,
        max_price: Decimal | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[Event], int]:
        query = select(Event).where(Event.starts_at > datetime.now(UTC))
        if name:
            query = query.where(Event.name.ilike(f"%{_escape_like(name)}%", escape="\\"))
        if venue:
            query = query.where(Event.venue.ilike(f"%{_escape_like(venue)}%", escape="\\"))
        if category:
            query = query.where(Event.category == category.strip().lower())
        if date_from is not None:
            query = query.where(Event.starts_at >= date_from)
        if date_to is not None:
            query = query.where(Event.starts_at <= date_to)
        if min_price is not None:
            query = query.where(Event.ticket_price >= min_price)
        if max_price is not None:
            query = query.where(Event.ticket_price <= max_price)

        total = self.db.scalar(select(func.count()).select_from(query.subquery())) or 0
        items = list(
            self.db.scalars(query.order_by(Event.starts_at.asc()).limit(limit).offset(offset)).all()
        )
        return items, total

    def count_all_bookings(self, event_id: int) -> int:
        return (
            self.db.scalar(select(func.count(Booking.id)).where(Booking.event_id == event_id)) or 0
        )

    def sum_confirmed_tickets(self, event_id: int) -> int:
        return (
            self.db.scalar(
                select(func.coalesce(func.sum(Booking.tickets), 0)).where(
                    Booking.event_id == event_id,
                    Booking.status == "confirmed",
                )
            )
            or 0
        )

    def add_seats_atomic(self, event_id: int, seats: int) -> int:
        result = self.db.execute(
            update(Event)
            .where(Event.id == event_id)
            .values(
                seats_available=Event.seats_available + seats,
                total_seats=Event.total_seats + seats,
            )
        )
        return result.rowcount

    def reserve_seats_atomic(self, event_id: int, tickets: int, now: datetime) -> int:
        result = self.db.execute(
            update(Event)
            .where(
                Event.id == event_id,
                Event.starts_at > now,
                Event.seats_available >= tickets,
            )
            .values(seats_available=Event.seats_available - tickets)
        )
        return result.rowcount

    def release_seats_atomic(self, event_id: int, tickets: int) -> int:
        result = self.db.execute(
            update(Event)
            .where(Event.id == event_id)
            .values(seats_available=Event.seats_available + tickets)
        )
        return result.rowcount
