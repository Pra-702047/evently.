import { useState, type FormEvent } from 'react'
import type { EventItem } from '../types'
import { Modal } from './Modal'

type AddSeatsModalProps = {
  event: EventItem | null
  busy?: boolean
  onConfirm: (eventId: number, seats: number) => Promise<void>
  onClose: () => void
}

function AddSeatsForm({
  event,
  busy,
  onConfirm,
  onClose,
}: {
  event: EventItem
  busy: boolean
  onConfirm: (eventId: number, seats: number) => Promise<void>
  onClose: () => void
}) {
  const [seats, setSeats] = useState('25')
  const [error, setError] = useState('')

  const parsed = Number(seats)
  const valid = Number.isInteger(parsed) && parsed >= 1

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid) {
      setError('Enter a whole number of seats (1 or more).')
      return
    }
    setError('')
    try {
      await onConfirm(event.id, parsed)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add seats')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      eyebrow={event.event_code}
      title="Add seats to event"
      subtitle={`Current inventory for ${event.name}: ${event.seats_available} available (${event.total_seats} total).`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-xs text-zinc-400">
          Seats to add
          <input
            required
            type="number"
            min="1"
            step="1"
            className="field mt-2"
            value={seats}
            onChange={(e) => setSeats(e.target.value)}
          />
        </label>

        {valid && (
          <p className="text-xs text-zinc-400">
            New availability after update:{' '}
            <span className="font-semibold text-accent">{event.seats_available + parsed}</span>{' '}
            seats
          </p>
        )}

        {error && (
          <p role="alert" className="text-sm text-red-300">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary text-xs">
            Cancel
          </button>
          <button type="submit" disabled={busy || !valid} className="btn-primary text-xs">
            {busy ? 'Updating...' : 'Confirm add seats'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function AddSeatsModal({ event, busy = false, onConfirm, onClose }: AddSeatsModalProps) {
  if (!event) return null
  return (
    <AddSeatsForm
      key={event.id}
      event={event}
      busy={busy}
      onConfirm={onConfirm}
      onClose={onClose}
    />
  )
}
