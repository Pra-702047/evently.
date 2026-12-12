import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { setToken } from './services/api'
import type { Booking } from './types'

const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

const upcomingEvent = {
  id: 1,
  event_code: 'ROCK-2027',
  name: 'Nagpur Rock Night',
  venue: 'Mankapur Stadium',
  category: 'concert',
  starts_at: futureDate,
  ticket_price: '500.00',
  total_seats: 100,
  seats_available: 12,
}

const soldOutEvent = {
  id: 2,
  event_code: 'SOLD-2027',
  name: 'Sold Out Jazz',
  venue: 'City Hall',
  category: 'concert',
  starts_at: futureDate,
  ticket_price: '750.00',
  total_seats: 50,
  seats_available: 0,
}

const startedEvent = {
  id: 3,
  event_code: 'PAST-2026',
  name: 'Started Summit',
  venue: 'Tech Park',
  category: 'conference',
  starts_at: pastDate,
  ticket_price: '1200.00',
  total_seats: 80,
  seats_available: 10,
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Total-Count': Array.isArray(body) ? String(body.length) : '0',
      ...headers,
    },
  })
}

describe('Evently application', () => {
  beforeEach(() => {
    window.location.hash = ''
    localStorage.clear()
    setToken(null)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders brand, upcoming events when signed in, and disables booking for sold-out or started events', async () => {
    localStorage.setItem('evently_token', 'user-token')
    setToken('user-token')

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 2, email: 'user@example.com', role: 'user' })
      }
      if (url.endsWith('/api/events?limit=12&offset=0')) {
        return jsonResponse([upcomingEvent, soldOutEvent, startedEvent])
      }
      return jsonResponse({ detail: 'Not found' }, 404)
    })

    render(<App />)

    expect(screen.getByRole('button', { name: /evently/i })).toBeInTheDocument()
    expect(await screen.findByText('Nagpur Rock Night')).toBeInTheDocument()

    const soldOutCard = screen.getByText('Sold Out Jazz').closest('article')!
    expect(within(soldOutCard).getByRole('button', { name: /sold out/i })).toBeDisabled()

    const startedCard = screen.getByText('Started Summit').closest('article')!
    expect(within(startedCard).getByRole('button', { name: /started/i })).toBeDisabled()
  })

  it('prompts guests to sign in before browsing protected events, then allows login and booking', async () => {
    const user = userEvent.setup()
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.includes('/api/events?')) {
        return jsonResponse([upcomingEvent])
      }
      if (url.endsWith('/api/auth/login') && init?.method === 'POST') {
        return jsonResponse({ access_token: 'fresh-jwt', token_type: 'bearer' })
      }
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 7, email: 'guest@example.com', role: 'user' })
      }
      if (url.endsWith('/api/events/1/book') && init?.method === 'POST') {
        return jsonResponse(
          {
            id: 22,
            event_id: 1,
            tickets: 1,
            unit_price: '500.00',
            total_price: '500.00',
            booked_at: new Date().toISOString(),
            status: 'confirmed',
            cancelled_at: null,
            event: upcomingEvent,
          },
          201,
        )
      }
      return jsonResponse({ detail: 'Not found' }, 404)
    })

    render(<App />)
    expect(await screen.findByText(/sign in to browse & book upcoming events/i)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()

    await user.click(screen.getAllByRole('button', { name: /log in/i })[0])
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/email address/i), 'guest@example.com')
    await user.type(within(dialog).getByLabelText(/password/i), 'StrongPass123')
    await user.click(within(dialog).getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('guest@example.com')).toBeInTheDocument()
    expect(await screen.findByText('Nagpur Rock Night')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^book$/i }))
    expect(await screen.findByText(/1 ticket booked for nagpur rock night/i)).toBeInTheDocument()
  })

  it('queries backend search endpoint when filters are applied and supports event details view', async () => {
    const user = userEvent.setup()
    localStorage.setItem('evently_token', 'user-token')
    setToken('user-token')

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 2, email: 'user@example.com', role: 'user' })
      }
      if (url.includes('/api/events/search')) {
        return jsonResponse([upcomingEvent])
      }
      if (url.endsWith('/api/events/1')) {
        return jsonResponse(upcomingEvent)
      }
      if (url.includes('/api/events?')) {
        return jsonResponse([upcomingEvent, soldOutEvent])
      }
      return jsonResponse({ detail: 'Not found' }, 404)
    })

    render(<App />)
    await screen.findByText('Sold Out Jazz')

    await user.type(screen.getByPlaceholderText(/search by event name/i), 'Rock')
    await user.selectOptions(screen.getByLabelText(/category filter/i), 'concert')

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/events/search?'),
        expect.anything(),
      )
    })

    await user.click(screen.getByRole('button', { name: /view details/i }))
    expect(await screen.findByText(/event code: rock-2027/i)).toBeInTheDocument()
    expect(screen.getByText(/12 of 100 seats remaining/i)).toBeInTheDocument()
  })

  it('handles booking cancellation confirmation modal and expired token 401', async () => {
    const user = userEvent.setup()
    localStorage.setItem('evently_token', 'valid-token')
    setToken('valid-token')

    let bookings: Booking[] = [
      {
        id: 10,
        event_id: 1,
        tickets: 2,
        unit_price: '500.00',
        total_price: '1000.00',
        booked_at: new Date().toISOString(),
        status: 'confirmed',
        cancelled_at: null,
        event: {
          id: 1,
          event_code: 'ROCK-2027',
          name: 'Nagpur Rock Night',
          venue: 'Mankapur Stadium',
          category: 'concert',
          starts_at: futureDate,
        },
      },
    ]

    let expireNextBookingFetch = false
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 5, email: 'buyer@example.com', role: 'user' })
      }
      if (url.includes('/api/events?')) {
        return jsonResponse([upcomingEvent])
      }
      if (url.includes('/api/bookings/me')) {
        if (expireNextBookingFetch) {
          return jsonResponse({ detail: 'Token expired' }, 401)
        }
        return jsonResponse(bookings)
      }
      if (url.endsWith('/api/bookings/10/cancel') && init?.method === 'POST') {
        bookings = [{ ...bookings[0], status: 'cancelled', cancelled_at: new Date().toISOString() }]
        expireNextBookingFetch = true
        return jsonResponse(bookings[0])
      }
      return jsonResponse({ detail: 'Not found' }, 404)
    })

    render(<App />)
    await screen.findByText('buyer@example.com')

    await user.click(screen.getByRole('button', { name: /my bookings/i }))
    expect(await screen.findByText(/booking #10/i)).toBeInTheDocument()
    expect(screen.getByText(/eligible for cancellation/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /cancel booking/i }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/confirm cancellation/i)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: /yes, cancel booking/i }))

    await waitFor(() => {
      expect(screen.getByText(/booking cancelled and seats released/i)).toBeInTheDocument()
    })

    await waitFor(() => {
      expect(screen.getByText(/your session expired\. please sign in again\./i)).toBeInTheDocument()
    })
    expect(localStorage.getItem('evently_token')).toBeNull()
  })

  it('blocks non-admin users from admin route and supports admin modal workflows', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/admin'
    localStorage.setItem('evently_token', 'user-token')
    setToken('user-token')

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 2, email: 'normal@example.com', role: 'user' })
      }
      return jsonResponse([])
    })

    const { unmount } = render(<App />)
    expect(await screen.findByText(/administrator access required/i)).toBeInTheDocument()
    unmount()

    window.location.hash = ''
    localStorage.setItem('evently_token', 'admin-token')
    setToken('admin-token')

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'admin@example.com', role: 'admin' })
      }
      if (url.includes('/api/events?')) {
        return jsonResponse([upcomingEvent])
      }
      if (url.includes('/api/admin/events')) {
        return jsonResponse([upcomingEvent])
      }
      if (url.endsWith('/api/events/1/add-seats') && init?.method === 'POST') {
        return jsonResponse({ ...upcomingEvent, seats_available: 32, total_seats: 120 })
      }
      return jsonResponse({ detail: 'Not found' }, 404)
    })

    render(<App />)
    await screen.findByText('admin@example.com')

    await user.click(screen.getByRole('button', { name: /^admin$/i }))
    expect(await screen.findByText(/admin dashboard/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /add seats/i }))
    const dialog = await screen.findByRole('dialog')
    await user.clear(within(dialog).getByLabelText(/seats to add/i))
    await user.type(within(dialog).getByLabelText(/seats to add/i), '20')
    await user.click(within(dialog).getByRole('button', { name: /confirm add seats/i }))

    await waitFor(() => {
      expect(screen.getByText(/20 seats added/i)).toBeInTheDocument()
    })
  })
})
