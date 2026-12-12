export type User = { id: number; email: string; role: 'user' | 'admin' }
export type EventItem = { id: number; event_code: string; name: string; venue: string; category: string; starts_at: string; ticket_price: string; seats_available: number }
export type Booking = { id: number; event_id: number; tickets: number; total_price: string; booked_at: string; status: 'confirmed' | 'cancelled' }
