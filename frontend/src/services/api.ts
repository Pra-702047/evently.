import type { Booking, EventItem, User } from '../types'
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'
let token = localStorage.getItem('evently_token')
export function setToken(value: string | null) { token = value; if (value) localStorage.setItem('evently_token', value); else localStorage.removeItem('evently_token') }
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } })
  if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.detail || 'Something went wrong') }
  if (response.status === 204) return undefined as T
  return response.json()
}
export const api = {
  register: (email: string, password: string) => request<User>('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request<User>('/api/auth/me'),
  login: (email: string, password: string) => request<{ access_token: string; token_type: string }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  events: (params = '') => request<EventItem[]>(`/api/events${params ? `/search?${params}` : ''}`),
  book: (id: number, tickets: number) => request<Booking>(`/api/events/${id}/book`, { method: 'POST', body: JSON.stringify({ tickets }) }),
  bookings: () => request<Booking[]>('/api/bookings/me'),
  cancel: (id: number) => request<Booking>(`/api/bookings/${id}/cancel`, { method: 'POST' }),
  createEvent: (payload: Omit<EventItem, 'id'>) => request<EventItem>('/api/events', { method: 'POST', body: JSON.stringify(payload) }),
  updateEvent: (id: number, payload: Partial<EventItem>) => request<EventItem>(`/api/events/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteEvent: (id: number) => request<void>(`/api/events/${id}`, { method: 'DELETE' }),
  addSeats: (id: number, seats: number) => request<EventItem>(`/api/events/${id}/add-seats`, { method: 'POST', body: JSON.stringify({ seats }) }),
}
