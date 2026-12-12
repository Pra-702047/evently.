from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.core.database import get_db
from app.models.event import Event
from app.models.user import User
from app.schemas.event import EventCreate, EventRead, EventUpdate, SeatAddition
from app.services.event_service import EventService

router = APIRouter(tags=["events"])


@router.get("/api/events", response_model=list[EventRead])
def list_events(
    response: Response,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[Event]:
    items, total = EventService(db).list_upcoming(limit=limit, offset=offset)
    response.headers["X-Total-Count"] = str(total)
    return items


@router.get("/api/events/search", response_model=list[EventRead])
def search_events(
    response: Response,
    name: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    min_price: Decimal | None = Query(default=None, ge=0),
    max_price: Decimal | None = Query(default=None, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[Event]:
    items, total = EventService(db).search_upcoming(
        name=name,
        venue=venue,
        category=category,
        date_from=date_from,
        date_to=date_to,
        min_price=min_price,
        max_price=max_price,
        limit=limit,
        offset=offset,
    )
    response.headers["X-Total-Count"] = str(total)
    return items


@router.get("/api/events/{event_id}", response_model=EventRead)
def get_event(
    event_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
) -> Event:
    return EventService(db).get_event(event_id)


@router.get("/api/admin/events", response_model=list[EventRead])
def list_admin_events(
    response: Response,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[Event]:
    items, total = EventService(db).list_all_admin(limit=limit, offset=offset)
    response.headers["X-Total-Count"] = str(total)
    return items


@router.post("/api/events", response_model=EventRead, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> Event:
    return EventService(db).create_event(payload)


@router.put("/api/events/{event_id}", response_model=EventRead)
def update_event(
    event_id: int,
    payload: EventUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> Event:
    return EventService(db).update_event(event_id, payload)


@router.delete("/api/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> None:
    EventService(db).delete_event(event_id)


@router.post("/api/events/{event_id}/add-seats", response_model=EventRead)
def add_seats(
    event_id: int,
    payload: SeatAddition,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> Event:
    return EventService(db).add_seats(event_id, payload.seats)
