import type {
  Booking,
  EventCreatePayload,
  EventFilters,
  EventItem,
  EventUpdatePayload,
  PaginatedResult,
  User,
} from '../types'
import { dateOnlyEndIso, dateOnlyStartIso } from '../utils/format'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const TOKEN_STORAGE_KEY = 'evently_token'

let token: string | null = localStorage.getItem(TOKEN_STORAGE_KEY)
let unauthorizedHandler: (() => void) | null = null

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getToken(): string | null {
  return token
}

export function setToken(value: string | null): void {
  token = value
  if (value) {
    localStorage.setItem(TOKEN_STORAGE_KEY, value)
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

function buildSearchParams(filters: Partial<EventFilters>, limit: number, offset: number): string {
  const params = new URLSearchParams()
  if (filters.name?.trim()) params.set('name', filters.name.trim())
  if (filters.venue?.trim()) params.set('venue', filters.venue.trim())
  if (filters.category && filters.category !== 'all') params.set('category', filters.category)
  if (filters.dateFrom) params.set('date_from', dateOnlyStartIso(filters.dateFrom))
  if (filters.dateTo) params.set('date_to', dateOnlyEndIso(filters.dateTo))
  if (filters.minPrice !== undefined && filters.minPrice !== '') {
    params.set('min_price', filters.minPrice)
  }
  if (filters.maxPrice !== undefined && filters.maxPrice !== '') {
    params.set('max_price', filters.maxPrice)
  }
  params.set('limit', String(limit))
  params.set('offset', String(offset))
  return params.toString()
}

async function requestWithHeaders<T>(
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; total: number }> {
  const hadToken = Boolean(token)
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    let message = 'Something went wrong'
    if (typeof body.detail === 'string') {
      message = body.detail
    } else if (Array.isArray(body.detail) && body.detail[0]?.msg) {
      message = String(body.detail[0].msg)
    }

    if (response.status === 401 && hadToken && unauthorizedHandler) {
      unauthorizedHandler()
    }
    throw new ApiError(message, response.status)
  }

  if (response.status === 204) {
    return { data: undefined as T, total: 0 }
  }

  const data = (await response.json()) as T
  const totalHeader = response.headers.get('X-Total-Count')
  const total = totalHeader !== null ? Number(totalHeader) : Array.isArray(data) ? data.length : 0
  return { data, total }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const { data } = await requestWithHeaders<T>(path, options)
  return data
}

export const api = {
  register: (email: string, password: string) =>
    request<User>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  login: (email: string, password: string) =>
    request<{ access_token: string; token_type: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<User>('/api/auth/me'),

  events: async (limit = 12, offset = 0): Promise<PaginatedResult<EventItem>> => {
    const { data, total } = await requestWithHeaders<EventItem[]>(
      `/api/events?limit=${limit}&offset=${offset}`,
    )
    return { items: data, total }
  },

  searchEvents: async (
    filters: Partial<EventFilters>,
    limit = 12,
    offset = 0,
  ): Promise<PaginatedResult<EventItem>> => {
    const qs = buildSearchParams(filters, limit, offset)
    const { data, total } = await requestWithHeaders<EventItem[]>(`/api/events/search?${qs}`)
    return { items: data, total }
  },

  getEvent: (id: number) => request<EventItem>(`/api/events/${id}`),

  adminEvents: async (limit = 50, offset = 0): Promise<PaginatedResult<EventItem>> => {
    const { data, total } = await requestWithHeaders<EventItem[]>(
      `/api/admin/events?limit=${limit}&offset=${offset}`,
    )
    return { items: data, total }
  },

  createEvent: (payload: EventCreatePayload) =>
    request<EventItem>('/api/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateEvent: (id: number, payload: EventUpdatePayload) =>
    request<EventItem>(`/api/events/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteEvent: (id: number) => request<void>(`/api/events/${id}`, { method: 'DELETE' }),

  addSeats: (id: number, seats: number) =>
    request<EventItem>(`/api/events/${id}/add-seats`, {
      method: 'POST',
      body: JSON.stringify({ seats }),
    }),

  book: (id: number, tickets: number) =>
    request<Booking>(`/api/events/${id}/book`, {
      method: 'POST',
      body: JSON.stringify({ tickets }),
    }),

  bookings: async (limit = 20, offset = 0): Promise<PaginatedResult<Booking>> => {
    const { data, total } = await requestWithHeaders<Booking[]>(
      `/api/bookings/me?limit=${limit}&offset=${offset}`,
    )
    return { items: data, total }
  },

  cancel: (id: number) => request<Booking>(`/api/bookings/${id}/cancel`, { method: 'POST' }),
}
