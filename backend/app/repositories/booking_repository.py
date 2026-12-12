from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, selectinload

from app.models.booking import Booking


class BookingRepository:
    """Data-access layer for Booking queries and conditional transitions."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, booking_id: int) -> Booking | None:
        return self.db.scalar(
            select(Booking).options(selectinload(Booking.event)).where(Booking.id == booking_id)
        )

    def add(self, booking: Booking) -> Booking:
        self.db.add(booking)
        return booking

    def list_for_user(self, user_id: int, *, limit: int, offset: int) -> tuple[list[Booking], int]:
        base = select(Booking).where(Booking.user_id == user_id)
        total = self.db.scalar(select(func.count()).select_from(base.subquery())) or 0
        items = list(
            self.db.scalars(
                base.options(selectinload(Booking.event))
                .order_by(Booking.booked_at.desc(), Booking.id.desc())
                .limit(limit)
                .offset(offset)
            ).all()
        )
        return items, total

    def mark_cancelled_atomic(self, booking_id: int, user_id: int, cancelled_at: datetime) -> int:
        result = self.db.execute(
            update(Booking)
            .where(
                Booking.id == booking_id,
                Booking.user_id == user_id,
                Booking.status == "confirmed",
            )
            .values(status="cancelled", cancelled_at=cancelled_at)
        )
        return result.rowcount
