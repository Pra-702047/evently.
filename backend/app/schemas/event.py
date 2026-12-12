from datetime import UTC, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Category = Literal["concert", "conference", "sports", "theatre"]


def ensure_aware_utc(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("Datetime must include timezone information (UTC or explicit offset)")
    return value.astimezone(UTC)


def serialize_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


class EventCreate(BaseModel):
    event_code: str = Field(min_length=2, max_length=50)
    name: str = Field(min_length=2, max_length=200)
    venue: str = Field(min_length=2, max_length=200)
    category: Category
    starts_at: datetime
    ticket_price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    seats_available: int = Field(ge=0)

    model_config = ConfigDict(extra="forbid")

    @field_validator("event_code")
    @classmethod
    def normalize_event_code(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("Event code must be at least 2 characters")
        return cleaned

    @field_validator("name", "venue")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Value must be at least 2 non-whitespace characters")
        return cleaned

    @field_validator("starts_at")
    @classmethod
    def validate_starts_at(cls, value: datetime) -> datetime:
        return ensure_aware_utc(value)


class EventUpdate(BaseModel):
    event_code: str | None = Field(default=None, min_length=2, max_length=50)
    name: str | None = Field(default=None, min_length=2, max_length=200)
    venue: str | None = Field(default=None, min_length=2, max_length=200)
    category: Category | None = None
    starts_at: datetime | None = None
    ticket_price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    seats_available: int | None = Field(default=None, ge=0)
    total_seats: int | None = Field(default=None, ge=0)

    model_config = ConfigDict(extra="forbid")

    @field_validator("event_code")
    @classmethod
    def normalize_event_code(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("Event code must be at least 2 characters")
        return cleaned

    @field_validator("name", "venue")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Value must be at least 2 non-whitespace characters")
        return cleaned

    @field_validator("starts_at")
    @classmethod
    def validate_starts_at(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        return ensure_aware_utc(value)


class EventRead(BaseModel):
    id: int
    event_code: str
    name: str
    venue: str
    category: str
    starts_at: datetime
    ticket_price: Decimal
    total_seats: int
    seats_available: int

    model_config = ConfigDict(from_attributes=True)

    @field_validator("starts_at", mode="after")
    @classmethod
    def normalize_output_utc(cls, value: datetime) -> datetime:
        return serialize_utc(value)


class SeatAddition(BaseModel):
    seats: int = Field(ge=1)

    model_config = ConfigDict(extra="forbid")
