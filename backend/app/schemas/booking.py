from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator

from app.schemas.event import serialize_utc


class BookingCreate(BaseModel):
    tickets: StrictInt = Field(ge=1)

    model_config = ConfigDict(extra="forbid")


class BookingEventSummary(BaseModel):
    id: int
    event_code: str
    name: str
    venue: str
    category: str
    starts_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @field_validator("starts_at", mode="after")
    @classmethod
    def normalize_output_utc(cls, value: datetime) -> datetime:
        return serialize_utc(value)


class BookingRead(BaseModel):
    id: int
    event_id: int
    tickets: int
    unit_price: Decimal
    total_price: Decimal
    booked_at: datetime
    status: str
    cancelled_at: datetime | None = None
    event: BookingEventSummary | None = None

    model_config = ConfigDict(from_attributes=True)

    @field_validator("booked_at", mode="after")
    @classmethod
    def normalize_booked_at(cls, value: datetime) -> datetime:
        return serialize_utc(value)

    @field_validator("cancelled_at", mode="after")
    @classmethod
    def normalize_cancelled_at(cls, value: datetime | None) -> datetime | None:
        return serialize_utc(value) if value is not None else None
