import { useState, type FormEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import type { EventCategory, EventCreatePayload, EventItem, EventUpdatePayload } from '../types'
import { localInputToUtcIso, toDateTimeLocalValue } from '../utils/format'
import { Modal } from './Modal'

type EventFormModalProps = {
  open: boolean
  editingEvent: EventItem | null
  busy?: boolean
  onSubmit: (payload: EventCreatePayload | EventUpdatePayload) => Promise<void>
  onClose: () => void
}

function defaultFutureLocal(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
  tomorrow.setMinutes(0, 0, 0)
  return toDateTimeLocalValue(tomorrow.toISOString())
}

function EventFormContent({
  editingEvent,
  busy,
  onSubmit,
  onClose,
}: {
  editingEvent: EventItem | null
  busy: boolean
  onSubmit: (payload: EventCreatePayload | EventUpdatePayload) => Promise<void>
  onClose: () => void
}) {
  const [eventCode, setEventCode] = useState(editingEvent?.event_code ?? '')
  const [name, setName] = useState(editingEvent?.name ?? '')
  const [venue, setVenue] = useState(editingEvent?.venue ?? '')
  const [category, setCategory] = useState<EventCategory>(
    (editingEvent?.category as EventCategory) || 'concert',
  )
  const [startsAt, setStartsAt] = useState(() =>
    editingEvent ? toDateTimeLocalValue(editingEvent.starts_at) : defaultFutureLocal(),
  )
  const [isPastDate, setIsPastDate] = useState(() =>
    Boolean(editingEvent && new Date(editingEvent.starts_at).getTime() <= Date.now()),
  )
  const [ticketPrice, setTicketPrice] = useState(editingEvent?.ticket_price ?? '499.00')
  const [seatsAvailable, setSeatsAvailable] = useState(
    editingEvent ? String(editingEvent.seats_available) : '100',
  )
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const parsedSeats = Number(seatsAvailable)
    if (!Number.isInteger(parsedSeats) || parsedSeats < 0) {
      setError('Available seats must be a non-negative integer.')
      return
    }
    if (Number(ticketPrice) < 0 || Number.isNaN(Number(ticketPrice))) {
      setError('Ticket price must be zero or greater.')
      return
    }

    try {
      const payload: EventCreatePayload = {
        event_code: eventCode.trim().toUpperCase(),
        name: name.trim(),
        venue: venue.trim(),
        category,
        starts_at: localInputToUtcIso(startsAt),
        ticket_price: Number(ticketPrice).toFixed(2),
        seats_available: parsedSeats,
      }
      await onSubmit(payload)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save event')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      eyebrow="Event inventory"
      title={editingEvent ? `Edit ${editingEvent.event_code}` : 'Create new event'}
      subtitle={
        editingEvent
          ? 'Update event schedule, pricing, or remaining seat availability.'
          : 'Publish an event with a unique code and initial seat capacity.'
      }
    >
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs text-zinc-400">
          Event code
          <input
            required
            minLength={2}
            maxLength={50}
            className="field mt-2 uppercase"
            placeholder="ROCK-2027"
            value={eventCode}
            onChange={(e) => setEventCode(e.target.value)}
          />
        </label>

        <label className="text-xs text-zinc-400">
          Category
          <select
            className="field mt-2"
            value={category}
            onChange={(e) => setCategory(e.target.value as EventCategory)}
          >
            <option value="concert">Concert</option>
            <option value="conference">Conference</option>
            <option value="sports">Sports</option>
            <option value="theatre">Theatre</option>
          </select>
        </label>

        <label className="text-xs text-zinc-400 sm:col-span-2">
          Event name
          <input
            required
            minLength={2}
            maxLength={200}
            className="field mt-2"
            placeholder="Nagpur Rock Night"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label className="text-xs text-zinc-400 sm:col-span-2">
          Venue
          <input
            required
            minLength={2}
            maxLength={200}
            className="field mt-2"
            placeholder="Mankapur Stadium"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
          />
        </label>

        <label className="text-xs text-zinc-400">
          Date and time
          <input
            required
            type="datetime-local"
            className="field mt-2"
            value={startsAt}
            onChange={(e) => {
              const nextValue = e.target.value
              setStartsAt(nextValue)
              setIsPastDate(Boolean(nextValue && new Date(nextValue).getTime() <= Date.now()))
            }}
          />
          {isPastDate && (
            <span className="mt-1.5 block text-[11px] text-amber-300">
              This date/time is in the past—it will appear in Admin Dashboard, not on public
              Discover.
            </span>
          )}
        </label>

        <label className="text-xs text-zinc-400">
          Ticket price (INR)
          <input
            required
            type="number"
            min="0"
            step="0.01"
            className="field mt-2"
            value={ticketPrice}
            onChange={(e) => setTicketPrice(e.target.value)}
          />
        </label>

        <label className="text-xs text-zinc-400">
          Available seats
          <input
            required
            type="number"
            min="0"
            step="1"
            className="field mt-2"
            value={seatsAvailable}
            onChange={(e) => setSeatsAvailable(e.target.value)}
          />
        </label>

        <div className="flex items-end justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary text-xs">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="btn-primary text-xs">
            {busy ? 'Saving...' : editingEvent ? 'Save changes' : 'Publish event'}{' '}
            <ArrowRight className="ml-1 inline" size={14} />
          </button>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-300 sm:col-span-2">
            {error}
          </p>
        )}
      </form>
    </Modal>
  )
}

export function EventFormModal({
  open,
  editingEvent,
  busy = false,
  onSubmit,
  onClose,
}: EventFormModalProps) {
  if (!open) return null
  return (
    <EventFormContent
      key={editingEvent?.id ?? 'new'}
      editingEvent={editingEvent}
      busy={busy}
      onSubmit={onSubmit}
      onClose={onClose}
    />
  )
}
