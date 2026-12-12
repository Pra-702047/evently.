from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, Field, ConfigDict

class BookingCreate(BaseModel):
    tickets: int = Field(ge=1)

class BookingRead(BaseModel):
    id: int
    event_id: int
    tickets: int
    total_price: Decimal
    booked_at: datetime
    status: str
    model_config = ConfigDict(from_attributes=True)
