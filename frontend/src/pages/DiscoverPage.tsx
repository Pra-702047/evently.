import { useEffect, useState } from 'react'
import { ArrowRight, ChevronDown, Compass, Lock, RotateCcw, Search, Ticket } from 'lucide-react'
import { EventCard } from '../components/EventCard'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'
import type { EventFilters, EventItem } from '../types'

const INITIAL_FILTERS: EventFilters = {
  name: '',
  venue: '',
  category: 'all',
  dateFrom: '',
  dateTo: '',
  minPrice: '',
  maxPrice: '',
}

const PAGE_SIZE = 12

type DiscoverPageProps = {
  refreshSignal: number
  bookingEventId: number | null
  onBook: (event: EventItem, tickets: number) => void
  onViewDetails: (event: EventItem) => void
  onError: (message: string) => void
}

export function DiscoverPage({
  refreshSignal,
  bookingEventId,
  onBook,
  onViewDetails,
  onError,
}: DiscoverPageProps) {
  const { user, initializing, openAuth } = useAuth()
  const [filters, setFilters] = useState<EventFilters>(INITIAL_FILTERS)
  const [events, setEvents] = useState<EventItem[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)

  const hasActiveFilters = Boolean(
    filters.name.trim() ||
    filters.venue.trim() ||
    filters.category !== 'all' ||
    filters.dateFrom ||
    filters.dateTo ||
    filters.minPrice !== '' ||
    filters.maxPrice !== '',
  )

  const fetchKey = user ? `${user.id}:${refreshSignal}:${offset}:${JSON.stringify(filters)}` : null
  const loading = initializing || Boolean(fetchKey && loadedKey !== fetchKey)

  useEffect(() => {
    if (initializing || !user || !fetchKey) return
    let cancelled = false
    const timer = window.setTimeout(
      async () => {
        try {
          const result = hasActiveFilters
            ? await api.searchEvents(filters, PAGE_SIZE, offset)
            : await api.events(PAGE_SIZE, offset)
          if (!cancelled) {
            setEvents(result.items)
            setTotal(result.total)
            setLoadedKey(fetchKey)
          }
        } catch (err) {
          if (!cancelled) {
            setEvents([])
            setTotal(0)
            setLoadedKey(fetchKey)
            onError(err instanceof Error ? err.message : 'Unable to load events')
          }
        }
      },
      hasActiveFilters ? 120 : 0,
    )

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [initializing, user, fetchKey, filters, hasActiveFilters, offset, onError])

  const updateFilter = <K extends keyof EventFilters>(key: K, value: EventFilters[K]) => {
    setOffset(0)
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  const clearFilters = () => {
    setOffset(0)
    setFilters(INITIAL_FILTERS)
  }

  return (
    <>
      <section className="relative overflow-hidden rounded-[30px] border border-white/10 bg-[#14171a] px-7 py-12 md:px-14 md:py-16">
        <div className="pointer-events-none absolute -right-16 -top-32 h-96 w-96 rounded-full bg-accent/10 blur-3xl" />
        <div className="pointer-events-none absolute bottom-[-180px] right-[25%] h-80 w-80 rounded-full bg-violet-500/10 blur-3xl" />
        <div className="relative max-w-2xl">
          <div className="eyebrow mb-5 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Your city. Your scene. Your
            moment.
          </div>
          <h1 className="display text-5xl font-semibold leading-[1.05] tracking-tight md:text-7xl">
            Find your <span className="text-accent">next</span>
            <br />
            unforgettable.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-zinc-400">
            Discover concerts, conferences, sports, and theatre near you—with live seat inventory
            and instant booking confirmation.
          </p>
          <button
            type="button"
            onClick={() =>
              document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' })
            }
            className="btn-primary mt-8"
          >
            Explore events <ArrowRight className="ml-2 inline" size={16} />
          </button>
        </div>
        <div className="absolute bottom-8 right-10 hidden text-right md:block">
          <div className="display text-6xl font-semibold text-white/10">LIVE</div>
          <div className="eyebrow text-zinc-500">Atomic seat reservation.</div>
        </div>
      </section>

      <section id="events" className="pt-14">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="eyebrow mb-2">Live discovery</div>
            <h2 className="display text-3xl font-semibold md:text-4xl">
              Upcoming events<span className="text-accent">.</span>
            </h2>
            <p className="mt-2 text-sm text-zinc-500">
              Filter by title, venue, category, date range, or ticket budget.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="btn-secondary flex items-center gap-1.5 text-xs"
              >
                <RotateCcw size={13} />
                Clear filters
              </button>
            )}
            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs text-zinc-400">
              <Compass size={14} /> {total} experiences
            </div>
          </div>
        </div>

        <div className="mb-8 grid gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
              size={16}
            />
            <input
              aria-label="Search by event name"
              className="field pl-10 text-sm"
              placeholder="Search by event name..."
              value={filters.name}
              onChange={(e) => updateFilter('name', e.target.value)}
            />
          </div>

          <input
            aria-label="Filter by venue"
            className="field text-sm"
            placeholder="Venue..."
            value={filters.venue}
            onChange={(e) => updateFilter('venue', e.target.value)}
          />

          <div className="relative">
            <select
              aria-label="Category filter"
              className="field appearance-none pr-9 text-sm"
              value={filters.category}
              onChange={(e) => updateFilter('category', e.target.value)}
            >
              <option value="all">All categories</option>
              <option value="concert">Concert</option>
              <option value="conference">Conference</option>
              <option value="sports">Sports</option>
              <option value="theatre">Theatre</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
              size={15}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              aria-label="From date"
              type="date"
              className="field px-2.5 text-xs"
              value={filters.dateFrom}
              onChange={(e) => updateFilter('dateFrom', e.target.value)}
            />
            <input
              aria-label="To date"
              type="date"
              className="field px-2.5 text-xs"
              value={filters.dateTo}
              onChange={(e) => updateFilter('dateTo', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              aria-label="Minimum price"
              type="number"
              min="0"
              placeholder="Min ₹"
              className="field px-2.5 text-xs"
              value={filters.minPrice}
              onChange={(e) => updateFilter('minPrice', e.target.value)}
            />
            <input
              aria-label="Maximum price"
              type="number"
              min="0"
              placeholder="Max ₹"
              className="field px-2.5 text-xs"
              value={filters.maxPrice}
              onChange={(e) => updateFilter('maxPrice', e.target.value)}
            />
          </div>
        </div>

        {!user && !initializing ? (
          <div className="glass rounded-3xl p-10 text-center">
            <Lock className="mx-auto mb-3 text-accent" size={28} />
            <h3 className="display text-2xl font-semibold">
              Sign in to browse &amp; book upcoming events
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
              Event discovery, search filters, and ticket booking are protected for signed-in
              members.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="btn-secondary text-xs"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="btn-primary text-xs"
              >
                Create account
              </button>
            </div>
          </div>
        ) : loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="glass h-80 animate-pulse rounded-2xl border border-white/5"
              />
            ))}
          </div>
        ) : events.length ? (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event, index) => (
                <EventCard
                  key={event.id}
                  event={event}
                  index={index}
                  bookingBusy={bookingEventId === event.id}
                  onBook={onBook}
                  onViewDetails={onViewDetails}
                />
              ))}
            </div>

            {total > PAGE_SIZE && (
              <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-6 text-xs text-zinc-400">
                <span>
                  Showing {offset + 1}–{Math.min(offset + events.length, total)} of {total}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={offset === 0}
                    onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                    className="btn-secondary px-4 py-2 text-xs disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={offset + events.length >= total}
                    onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                    className="btn-secondary px-4 py-2 text-xs disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/10 py-16 text-center">
            <Ticket className="mx-auto mb-3 text-zinc-600" size={28} />
            <h3 className="display text-lg">No events found</h3>
            <p className="mt-1 text-sm text-zinc-500">
              Try adjusting your search keywords, date range, or price filters.
            </p>
          </div>
        )}
      </section>
    </>
  )
}
