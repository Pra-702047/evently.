from contextlib import asynccontextmanager
from datetime import datetime, timezone
from decimal import Decimal
from fastapi import Depends, FastAPI, HTTPException, Query, status
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.database import Base, engine, get_db
from app.core.security import create_access_token, hash_password, verify_password
from app.models import Booking, Event, User
from app.schemas.auth import LoginRequest, TokenResponse, UserCreate, UserRead
from app.schemas.event import EventCreate, EventRead, EventUpdate, SeatAddition
from app.schemas.booking import BookingCreate, BookingRead
from app.api.deps import get_current_user, require_admin

@asynccontextmanager
async def lifespan(_: FastAPI):
    # Convenient local bootstrap; production deployments should use versioned migrations.
    Base.metadata.create_all(bind=engine)
    yield

app = FastAPI(title="Event Ticket Booking API", version="1.0.0", lifespan=lifespan)

def _ensure_utc(value: datetime) -> datetime:
    """SQLite may return naive datetimes; interpret stored event times as UTC."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/api/auth/register", response_model=UserRead, status_code=201)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    user = User(email=payload.email.lower(), hashed_password=hash_password(payload.password))
    db.add(user)
    try:
        db.commit()
        db.refresh(user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Email is already registered")
    return user

@app.get("/api/auth/me", response_model=UserRead)
def current_profile(user: User = Depends(get_current_user)):
    return user

@app.post("/api/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return TokenResponse(access_token=create_access_token(user.id))

@app.get("/api/events", response_model=list[EventRead])
def list_events(db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    return db.scalars(select(Event).where(Event.starts_at > now).order_by(Event.starts_at)).all()

@app.get("/api/events/search", response_model=list[EventRead])
def search_events(
    name: str | None = None, venue: str | None = None, category: str | None = None,
    date_from: datetime | None = None, date_to: datetime | None = None,
    min_price: Decimal | None = Query(default=None, ge=0), max_price: Decimal | None = Query(default=None, ge=0),
    db: Session = Depends(get_db),
):
    query = select(Event).where(Event.starts_at > datetime.now(timezone.utc))
    if name: query = query.where(Event.name.ilike(f"%{name}%"))
    if venue: query = query.where(Event.venue.ilike(f"%{venue}%"))
    if category: query = query.where(Event.category == category.lower())
    if date_from: query = query.where(Event.starts_at >= date_from)
    if date_to: query = query.where(Event.starts_at <= date_to)
    if min_price is not None: query = query.where(Event.ticket_price >= min_price)
    if max_price is not None: query = query.where(Event.ticket_price <= max_price)
    return db.scalars(query.order_by(Event.starts_at)).all()

@app.post("/api/events", response_model=EventRead, status_code=201)
def create_event(payload: EventCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    event = Event(**payload.model_dump())
    db.add(event)
    try:
        db.commit(); db.refresh(event)
    except IntegrityError:
        db.rollback(); raise HTTPException(status_code=409, detail="Event code already exists")
    return event

@app.put("/api/events/{event_id}", response_model=EventRead)
def update_event(event_id: int, payload: EventUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    event = db.get(Event, event_id)
    if event is None: raise HTTPException(status_code=404, detail="Event not found")
    changes = payload.model_dump(exclude_unset=True)
    if "seats_available" in changes:
        confirmed = db.scalar(select(func.coalesce(func.sum(Booking.tickets), 0)).where(Booking.event_id == event_id, Booking.status == "confirmed"))
        if changes["seats_available"] < confirmed:
            raise HTTPException(status_code=409, detail="Available seats cannot be lower than already booked tickets")
    for key, value in changes.items(): setattr(event, key, value)
    try:
        db.commit(); db.refresh(event)
    except IntegrityError:
        db.rollback(); raise HTTPException(status_code=409, detail="Event code already exists")
    return event

@app.delete("/api/events/{event_id}", status_code=204)
def delete_event(event_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    event = db.get(Event, event_id)
    if event is None: raise HTTPException(status_code=404, detail="Event not found")
    existing_bookings = db.scalar(select(func.count(Booking.id)).where(Booking.event_id == event_id))
    if existing_bookings:
        raise HTTPException(status_code=409, detail="Events with booking history cannot be deleted")
    db.delete(event); db.commit()

@app.post("/api/events/{event_id}/add-seats", response_model=EventRead)
def add_seats(event_id: int, payload: SeatAddition, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    event = db.get(Event, event_id)
    if event is None: raise HTTPException(status_code=404, detail="Event not found")
    event.seats_available += payload.seats
    db.commit(); db.refresh(event)
    return event

@app.post("/api/events/{event_id}/book", response_model=BookingRead, status_code=201)
def book_event(event_id: int, payload: BookingCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    # Conditional atomic update prevents concurrent requests from overselling inventory.
    result = db.execute(update(Event).where(Event.id == event_id, Event.starts_at > now, Event.seats_available >= payload.tickets).values(seats_available=Event.seats_available - payload.tickets))
    if result.rowcount == 0:
        event = db.get(Event, event_id)
        if event is None: raise HTTPException(status_code=404, detail="Event not found")
        if _ensure_utc(event.starts_at) <= now: raise HTTPException(status_code=409, detail="This event has already started")
        raise HTTPException(status_code=409, detail="Not enough seats available")
    event = db.get(Event, event_id)
    booking = Booking(user_id=user.id, event_id=event_id, tickets=payload.tickets, total_price=event.ticket_price * payload.tickets, status="confirmed")
    db.add(booking); db.commit(); db.refresh(booking)
    return booking

@app.get("/api/bookings/me", response_model=list[BookingRead])
def my_bookings(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.scalars(select(Booking).where(Booking.user_id == user.id).order_by(Booking.booked_at.desc())).all()

@app.post("/api/bookings/{booking_id}/cancel", response_model=BookingRead)
def cancel_booking(booking_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    booking = db.get(Booking, booking_id)
    if booking is None: raise HTTPException(status_code=404, detail="Booking not found")
    if booking.user_id != user.id: raise HTTPException(status_code=403, detail="You cannot cancel another user's booking")
    if booking.status == "cancelled": raise HTTPException(status_code=409, detail="Booking is already cancelled")
    event = db.get(Event, booking.event_id)
    if _ensure_utc(event.starts_at) <= datetime.now(timezone.utc): raise HTTPException(status_code=409, detail="Booking cannot be cancelled after the event starts")
    # Conditional status transition makes cancellation idempotent under concurrent requests.
    transition = db.execute(
        update(Booking)
        .where(Booking.id == booking_id, Booking.user_id == user.id, Booking.status == "confirmed")
        .values(status="cancelled")
    )
    if transition.rowcount == 0:
        db.rollback()
        raise HTTPException(status_code=409, detail="Booking is already cancelled")
    db.execute(update(Event).where(Event.id == event.id).values(seats_available=Event.seats_available + booking.tickets))
    db.commit(); db.refresh(booking)
    return booking
