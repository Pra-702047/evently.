export type UserRole = 'user' | 'admin'

export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre'

export type User = {
  id: number
  email: string
  role: UserRole
}

export type EventItem = {
  id: number
  event_code: string
  name: string
  venue: string
  category: EventCategory | string
  starts_at: string
  ticket_price: string
  total_seats: number
  seats_available: number
}

export type BookingEventSummary = {
  id: number
  event_code: string
  name: string
  venue: string
  category: string
  starts_at: string
}

export type Booking = {
  id: number
  event_id: number
  tickets: number
  unit_price: string
  total_price: string
  booked_at: string
  status: 'confirmed' | 'cancelled'
  cancelled_at: string | null
  event?: BookingEventSummary | null
}

export type EventFilters = {
  name: string
  venue: string
  category: string
  dateFrom: string
  dateTo: string
  minPrice: string
  maxPrice: string
}

export type PaginatedResult<T> = {
  items: T[]
  total: number
}

export type EventCreatePayload = {
  event_code: string
  name: string
  venue: string
  category: EventCategory
  starts_at: string
  ticket_price: string
  seats_available: number
}

export type EventUpdatePayload = Partial<EventCreatePayload> & {
  total_seats?: number
}
