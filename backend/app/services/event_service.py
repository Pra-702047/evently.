from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError, UnprocessableEntityError
from app.models.event import Event
from app.repositories.event_repository import EventRepository
from app.schemas.event import EventCreate, EventUpdate


def _normalize_query_datetime(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


class EventService:
    """Business logic for event discovery, administration, and capacity rules."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.events = EventRepository(db)

    def list_upcoming(self, *, limit: int = 50, offset: int = 0) -> tuple[list[Event], int]:
        return self.events.list_upcoming(limit=limit, offset=offset)

    def list_all_admin(self, *, limit: int = 50, offset: int = 0) -> tuple[list[Event], int]:
        return self.events.list_all(limit=limit, offset=offset)

    def get_event(self, event_id: int) -> Event:
        event = self.events.get_by_id(event_id)
        if event is None:
            raise NotFoundError("Event not found")
        return event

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
        norm_from = _normalize_query_datetime(date_from)
        norm_to = _normalize_query_datetime(date_to)
        if norm_from is not None and norm_to is not None and norm_from > norm_to:
            raise UnprocessableEntityError("date_from cannot be later than date_to")
        if min_price is not None and max_price is not None and min_price > max_price:
            raise UnprocessableEntityError("min_price cannot exceed max_price")

        return self.events.search_upcoming(
            name=name.strip() if name else None,
            venue=venue.strip() if venue else None,
            category=category,
            date_from=norm_from,
            date_to=norm_to,
            min_price=min_price,
            max_price=max_price,
            limit=limit,
            offset=offset,
        )

    def create_event(self, payload: EventCreate) -> Event:
        data = payload.model_dump()
        data["total_seats"] = payload.seats_available
        event = Event(**data)
        self.events.add(event)
        try:
            self.db.commit()
            self.db.refresh(event)
        except IntegrityError as exc:
            self.db.rollback()
            raise ConflictError("Event code already exists") from exc
        return event

    def update_event(self, event_id: int, payload: EventUpdate) -> Event:
        event = self.events.get_by_id(event_id)
        if event is None:
            raise NotFoundError("Event not found")

        changes = payload.model_dump(exclude_unset=True)
        confirmed = self.events.sum_confirmed_tickets(event_id)

        if "total_seats" in changes and "seats_available" in changes:
            if changes["total_seats"] != confirmed + changes["seats_available"]:
                raise ConflictError("total_seats must equal confirmed tickets plus seats_available")
        elif "total_seats" in changes:
            if changes["total_seats"] < confirmed:
                raise ConflictError("Total seats cannot be lower than already confirmed bookings")
            changes["seats_available"] = changes["total_seats"] - confirmed
        elif "seats_available" in changes:
            changes["total_seats"] = confirmed + changes["seats_available"]

        for key, value in changes.items():
            setattr(event, key, value)

        try:
            self.db.commit()
            self.db.refresh(event)
        except IntegrityError as exc:
            self.db.rollback()
            raise ConflictError("Event code already exists") from exc
        return event

    def delete_event(self, event_id: int) -> None:
        event = self.events.get_by_id(event_id)
        if event is None:
            raise NotFoundError("Event not found")
        if self.events.count_all_bookings(event_id) > 0:
            raise ConflictError("Events with booking history cannot be deleted")
        self.events.delete(event)
        self.db.commit()

    def add_seats(self, event_id: int, seats: int) -> Event:
        updated = self.events.add_seats_atomic(event_id, seats)
        if updated == 0:
            self.db.rollback()
            raise NotFoundError("Event not found")
        self.db.commit()
        event = self.events.get_by_id(event_id)
        if event is None:  # pragma: no cover - defensive guard
            raise NotFoundError("Event not found")
        return event
