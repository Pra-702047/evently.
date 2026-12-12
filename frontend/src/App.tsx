import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, CalendarDays, Check, ChevronDown, Compass, LogOut, MapPin, Search, ShieldCheck, Ticket, X } from 'lucide-react'
import { api, setToken } from './services/api'
import type { Booking, EventItem, User } from './types'

type AuthMode = 'login' | 'register'
const money = (value: string | number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value))
const dateLabel = (value: string) => new Date(value).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const isFuture = (value: string) => new Date(value).getTime() > Date.now()

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [events, setEvents] = useState<EventItem[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [page, setPage] = useState<'discover' | 'bookings' | 'admin'>('discover')
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [ticketCounts, setTicketCounts] = useState<Record<number, number>>({})
  const [eventForm, setEventForm] = useState({ event_code: '', name: '', venue: '', category: 'concert', starts_at: '', ticket_price: '499', seats_available: 100 })

  const loadEvents = async () => { try { setEvents(await api.events()) } catch { setEvents([]) } }
  const loadBookings = async () => { try { setBookings(await api.bookings()) } catch { setBookings([]) } }
  useEffect(() => { void loadEvents(); if (localStorage.getItem('evently_token')) { api.me().then(setUser).catch(() => setToken(null)) } }, [])
  useEffect(() => { if (user) void loadBookings(); else setBookings([]) }, [user])

  const visibleEvents = useMemo(() => events.filter(event => {
    const matchesText = `${event.name} ${event.venue} ${event.category}`.toLowerCase().includes(search.toLowerCase())
    const date = new Date(event.starts_at).getTime()
    const minDate = dateFrom ? new Date(dateFrom).getTime() : -Infinity
    const maxDate = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : Infinity
    const price = Number(event.ticket_price)
    return matchesText && (category === 'all' || event.category === category) && date >= minDate && date <= maxDate && (minPrice === '' || price >= Number(minPrice)) && (maxPrice === '' || price <= Number(maxPrice))
  }), [events, search, category, dateFrom, dateTo, minPrice, maxPrice])

  async function submitAuth(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      if (authMode === 'register') await api.register(email, password)
      const result = await api.login(email, password)
      setToken(result.access_token)
      const profile = await api.me()
      setUser(profile)
      setAuthMode(null); setPassword(''); setNotice(authMode === 'register' ? 'Account created. Welcome to Evently!' : 'You are signed in.')
      await loadBookings()
    } catch (err) { setError(err instanceof Error ? err.message : 'Authentication failed') }
    finally { setBusy(false) }
  }

  function logout() { setToken(null); setUser(null); setPage('discover'); setNotice('You have signed out.') }
  async function book(event: EventItem) {
    if (!user) { setAuthMode('login'); return }
    const tickets = ticketCounts[event.id] || 1; setError(''); setNotice('')
    try { await api.book(event.id, tickets); setNotice(`${tickets} ticket${tickets > 1 ? 's' : ''} booked for ${event.name}.`); await Promise.all([loadEvents(), loadBookings()]) }
    catch (err) { setError(err instanceof Error ? err.message : 'Booking failed') }
  }
  async function cancel(booking: Booking) {
    try { await api.cancel(booking.id); setNotice('Booking cancelled and seats released.'); await Promise.all([loadEvents(), loadBookings()]) }
    catch (err) { setError(err instanceof Error ? err.message : 'Cancellation failed') }
  }
  async function adminUpdate(event: EventItem) {
    const name = window.prompt('Update event name', event.name)
    if (!name || name.trim() === event.name) return
    try { await api.updateEvent(event.id, { name: name.trim() }); setNotice('Event updated.'); await loadEvents() } catch (err) { setError(err instanceof Error ? err.message : 'Update failed') }
  }
  async function adminDelete(event: EventItem) {
    if (!window.confirm(`Delete ${event.name}?`)) return
    try { await api.deleteEvent(event.id); setNotice('Event deleted.'); await loadEvents() } catch (err) { setError(err instanceof Error ? err.message : 'Delete failed') }
  }
  async function adminAddSeats(event: EventItem) {
    const value = window.prompt('How many seats should be added?', '50')
    const seats = Number(value)
    if (!Number.isInteger(seats) || seats < 1) return
    try { await api.addSeats(event.id, seats); setNotice(`${seats} seats added.`); await loadEvents() } catch (err) { setError(err instanceof Error ? err.message : 'Could not add seats') }
  }

  async function createEvent(e: FormEvent) {
    e.preventDefault(); setError('')
    try { await api.createEvent({ ...eventForm, starts_at: new Date(eventForm.starts_at).toISOString(), ticket_price: eventForm.ticket_price, seats_available: Number(eventForm.seats_available) }); setNotice('Event created.'); setEventForm({ event_code: '', name: '', venue: '', category: 'concert', starts_at: '', ticket_price: '499', seats_available: 100 }); await loadEvents() }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not create event') }
  }

  return <div className="min-h-screen bg-ink text-zinc-100">
    <header className="sticky top-0 z-30 border-b border-white/5 bg-ink/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
        <button onClick={() => setPage('discover')} className="display flex items-center gap-2 text-xl font-bold tracking-tight"><span className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-ink"><Ticket size={17}/></span>evently<span className="text-accent">.</span></button>
        <nav className="hidden items-center gap-8 text-sm text-zinc-400 md:flex"><button onClick={() => setPage('discover')} className={page === 'discover' ? 'text-white' : 'hover:text-white'}>Discover</button>{user && <button onClick={() => setPage('bookings')} className={page === 'bookings' ? 'text-white' : 'hover:text-white'}>My bookings</button>}{user?.role === 'admin' && <button onClick={() => setPage('admin')} className={page === 'admin' ? 'text-white' : 'hover:text-white'}>Admin</button>}</nav>
        <div className="flex items-center gap-3">{user ? <><span className="hidden max-w-40 truncate text-xs text-zinc-400 sm:block">{user.email}</span><button onClick={logout} className="btn-secondary flex items-center gap-2 text-xs"><LogOut size={14}/> Sign out</button></> : <><button onClick={() => setAuthMode('login')} className="hidden text-sm text-zinc-300 hover:text-white sm:block">Log in</button><button onClick={() => setAuthMode('register')} className="btn-primary text-sm">Get started <ArrowRight className="ml-1 inline" size={15}/></button></>}</div>
      </div>
    </header>

    <main className="mx-auto max-w-7xl px-5 pb-20 pt-10 lg:px-8">
      {notice && <div className="mb-5 flex items-center justify-between rounded-xl border border-accent/20 bg-accent/10 px-4 py-3 text-sm text-accent"><span className="flex items-center gap-2"><Check size={16}/>{notice}</span><button onClick={() => setNotice('')}><X size={15}/></button></div>}
      {error && <div className="mb-5 flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}<button onClick={() => setError('')}><X size={15}/></button></div>}

      {page === 'discover' && <>
        <section className="relative overflow-hidden rounded-[30px] border border-white/10 bg-[#14171a] px-7 py-12 md:px-14 md:py-16">
          <div className="pointer-events-none absolute -right-16 -top-32 h-96 w-96 rounded-full bg-accent/10 blur-3xl"/><div className="pointer-events-none absolute bottom-[-180px] right-[25%] h-80 w-80 rounded-full bg-violet-500/10 blur-3xl"/>
          <div className="relative max-w-2xl"><div className="eyebrow mb-5 flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent"/> Your city. Your scene. Your moment.</div><h1 className="display text-5xl font-semibold leading-[1.05] tracking-tight md:text-7xl">Find your <span className="text-accent">next</span><br/>unforgettable.</h1><p className="mt-6 max-w-lg text-base leading-7 text-zinc-400">From front-row nights to ideas worth sharing. Discover experiences happening around you and save your seat.</p><button onClick={() => document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' })} className="btn-primary mt-8">Explore events <ArrowRight className="ml-2 inline" size={16}/></button></div>
          <div className="absolute bottom-8 right-10 hidden text-right md:block"><div className="display text-6xl font-semibold text-white/10">LIVE</div><div className="eyebrow text-zinc-500">Make memories, not plans.</div></div>
        </section>
        <section id="events" className="pt-14"><div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><div className="eyebrow mb-2">The good stuff</div><h2 className="display text-3xl font-semibold md:text-4xl">Upcoming events<span className="text-accent">.</span></h2><p className="mt-2 text-sm text-zinc-500">A little something for every kind of curious.</p></div><div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-zinc-400"><Compass size={14}/> {visibleEvents.length} experiences</div></div>
          <div className="mb-7 flex flex-col gap-3 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={17}/><input className="field pl-11" placeholder="Search events, venues, vibes..." value={search} onChange={e => setSearch(e.target.value)}/></div><div className="relative"><select className="field min-w-44 appearance-none pr-10" value={category} onChange={e => setCategory(e.target.value)}><option value="all">All categories</option><option value="concert">Concert</option><option value="conference">Conference</option><option value="sports">Sports</option><option value="theatre">Theatre</option></select><ChevronDown className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500" size={15}/></div><div className="grid grid-cols-2 gap-2 sm:flex"><input aria-label="From date" type="date" className="field text-xs sm:w-36" value={dateFrom} onChange={e => setDateFrom(e.target.value)}/><input aria-label="To date" type="date" className="field text-xs sm:w-36" value={dateTo} onChange={e => setDateTo(e.target.value)}/></div><div className="grid grid-cols-2 gap-2 sm:flex"><input aria-label="Minimum price" type="number" min="0" placeholder="Min ₹" className="field text-xs sm:w-24" value={minPrice} onChange={e => setMinPrice(e.target.value)}/><input aria-label="Maximum price" type="number" min="0" placeholder="Max ₹" className="field text-xs sm:w-24" value={maxPrice} onChange={e => setMaxPrice(e.target.value)}/></div></div>
          {visibleEvents.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{visibleEvents.map((event, index) => <article key={event.id} className="event-card glass overflow-hidden rounded-2xl"><div className={`relative flex h-40 items-end overflow-hidden p-5 ${['bg-gradient-to-br from-fuchsia-950 via-purple-950 to-zinc-900','bg-gradient-to-br from-emerald-950 via-teal-950 to-zinc-900','bg-gradient-to-br from-amber-950 via-orange-950 to-zinc-900'][index % 3]}`}><div className="absolute -right-6 -top-10 h-40 w-40 rounded-full border-[24px] border-white/5"/><div className="absolute right-10 top-5 h-24 w-24 rounded-full border border-white/10"/><span className="relative rounded-full border border-white/20 bg-black/20 px-3 py-1 text-[10px] font-semibold uppercase tracking-[.18em]">{event.category}</span><span className="absolute right-5 top-5 text-xs text-white/50">{event.event_code}</span></div><div className="p-5"><h3 className="display text-xl font-semibold">{event.name}</h3><div className="mt-4 space-y-2 text-xs text-zinc-400"><div className="flex items-center gap-2"><CalendarDays size={14} className="text-accent"/>{dateLabel(event.starts_at)}</div><div className="flex items-center gap-2"><MapPin size={14} className="text-accent"/>{event.venue}</div><div className="flex items-center gap-2"><Ticket size={14} className="text-accent"/>{event.seats_available} seats left</div></div><div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4"><div><div className="text-[10px] uppercase tracking-widest text-zinc-500">Starting at</div><div className="display text-xl font-semibold">{money(event.ticket_price)}</div></div><div className="flex items-center gap-2"><select aria-label={`Tickets for ${event.name}`} className="field w-[68px] px-2 py-2 text-sm" value={ticketCounts[event.id] || 1} onChange={e => setTicketCounts({ ...ticketCounts, [event.id]: Number(e.target.value) })}>{Array.from({ length: Math.min(8, event.seats_available) }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}</select><button disabled={!event.seats_available || !isFuture(event.starts_at)} onClick={() => void book(event)} className="btn-primary px-4 py-2.5 text-xs">{event.seats_available ? 'Book' : 'Sold out'}</button></div></div>{user?.role === 'admin' && <div className="mt-4 flex gap-2 border-t border-white/5 pt-3"><button onClick={() => void adminUpdate(event)} className="btn-secondary text-[11px]">Edit</button><button onClick={() => void adminAddSeats(event)} className="btn-secondary text-[11px]">Add seats</button><button onClick={() => void adminDelete(event)} className="btn-secondary text-[11px] text-red-300">Delete</button></div>}</div></article>)}</div> : <div className="rounded-2xl border border-dashed border-white/10 py-16 text-center"><Ticket className="mx-auto mb-3 text-zinc-600" size={28}/><h3 className="display text-lg">No events found</h3><p className="mt-1 text-sm text-zinc-500">Try another search or category.</p></div>}
        </section>
      </>}

      {page === 'bookings' && <section><div className="eyebrow mb-2">Your plans</div><h1 className="display text-4xl font-semibold">My bookings<span className="text-accent">.</span></h1><p className="mt-2 text-sm text-zinc-500">All your tickets, together in one place.</p><div className="mt-8 space-y-3">{bookings.length ? bookings.map(booking => { const event = events.find(item => item.id === booking.event_id); const cancellable = booking.status === 'confirmed' && event && isFuture(event.starts_at); return <div key={booking.id} className="glass flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5"><div><div className="text-xs text-zinc-500">Booking #{booking.id}</div><h3 className="display mt-1 text-lg font-semibold">{event?.name || `Event #${booking.event_id}`}</h3><p className="mt-1 text-xs text-zinc-400">{booking.tickets} tickets · {money(booking.total_price)} · {new Date(booking.booked_at).toLocaleString('en-IN')}</p></div><div className="flex items-center gap-3"><span className={`rounded-full px-3 py-1 text-xs ${booking.status === 'confirmed' ? 'bg-accent/10 text-accent' : 'bg-zinc-700/40 text-zinc-400'}`}>{booking.status}</span>{cancellable && <button onClick={() => void cancel(booking)} className="btn-secondary text-xs">Cancel</button>}</div></div> }) : <div className="rounded-2xl border border-dashed border-white/10 py-16 text-center"><Ticket className="mx-auto mb-3 text-zinc-600"/><p className="text-sm text-zinc-400">You haven't booked any events yet.</p><button onClick={() => setPage('discover')} className="btn-primary mt-4">Explore events</button></div>}</div></section>}

      {page === 'admin' && <section className="max-w-2xl"><div className="eyebrow mb-2">Control room</div><h1 className="display text-4xl font-semibold">Create an event<span className="text-accent">.</span></h1><p className="mt-2 text-sm text-zinc-500">Publish a new experience for the community.</p><form onSubmit={createEvent} className="glass mt-8 grid gap-4 rounded-2xl p-6 sm:grid-cols-2"><label className="text-xs text-zinc-400">Event code<input required className="field mt-2" value={eventForm.event_code} onChange={e => setEventForm({ ...eventForm, event_code: e.target.value })}/></label><label className="text-xs text-zinc-400">Event name<input required className="field mt-2" value={eventForm.name} onChange={e => setEventForm({ ...eventForm, name: e.target.value })}/></label><label className="text-xs text-zinc-400">Venue<input required className="field mt-2" value={eventForm.venue} onChange={e => setEventForm({ ...eventForm, venue: e.target.value })}/></label><label className="text-xs text-zinc-400">Category<select className="field mt-2" value={eventForm.category} onChange={e => setEventForm({ ...eventForm, category: e.target.value })}><option value="concert">Concert</option><option value="conference">Conference</option><option value="sports">Sports</option><option value="theatre">Theatre</option></select></label><label className="text-xs text-zinc-400">Date and time<input required type="datetime-local" className="field mt-2" value={eventForm.starts_at} onChange={e => setEventForm({ ...eventForm, starts_at: e.target.value })}/></label><label className="text-xs text-zinc-400">Ticket price (INR)<input required type="number" min="0" step="0.01" className="field mt-2" value={eventForm.ticket_price} onChange={e => setEventForm({ ...eventForm, ticket_price: e.target.value })}/></label><label className="text-xs text-zinc-400">Available seats<input required type="number" min="0" className="field mt-2" value={eventForm.seats_available} onChange={e => setEventForm({ ...eventForm, seats_available: Number(e.target.value) })}/></label><div className="flex items-end"><button className="btn-primary w-full">Publish event <ArrowRight className="ml-2 inline" size={15}/></button></div></form><p className="mt-4 text-xs text-zinc-500"><ShieldCheck className="mr-1 inline" size={13}/> Admin privileges must be assigned securely in the database by an operator.</p></section>}
    </main>

    <footer className="border-t border-white/5"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-7 text-xs text-zinc-600 lg:px-8"><span className="display text-base font-bold text-zinc-400">evently<span className="text-accent">.</span></span><span>Good things happen when you show up.</span><span>© {new Date().getFullYear()} Evently</span></div></footer>

    {authMode && <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) setAuthMode(null) }}><div className="glass w-full max-w-md rounded-3xl p-7 shadow-2xl"><div className="mb-6 flex items-start justify-between"><div><div className="eyebrow mb-2">Welcome to evently</div><h2 className="display text-3xl font-semibold">{authMode === 'login' ? 'Good to see you.' : 'Join the scene.'}</h2><p className="mt-2 text-sm text-zinc-500">{authMode === 'login' ? 'Sign in to manage your tickets.' : 'Create an account and find your next moment.'}</p></div><button onClick={() => setAuthMode(null)} className="rounded-full p-2 text-zinc-500 hover:bg-white/5"><X size={18}/></button></div><form onSubmit={submitAuth} className="space-y-4"><label className="block text-xs text-zinc-400">Email address<input required type="email" className="field mt-2" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)}/></label><label className="block text-xs text-zinc-400">Password<input required minLength={8} type="password" className="field mt-2" placeholder="At least 8 characters" value={password} onChange={e => setPassword(e.target.value)}/></label>{error && <p className="text-sm text-red-300">{error}</p>}<button disabled={busy} className="btn-primary w-full">{busy ? 'Please wait...' : authMode === 'login' ? 'Sign in' : 'Create account'} <ArrowRight className="ml-2 inline" size={15}/></button></form><p className="mt-5 text-center text-xs text-zinc-500">{authMode === 'login' ? "New to Evently?" : 'Already have an account?'} <button onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setError('') }} className="font-semibold text-accent">{authMode === 'login' ? 'Create an account' : 'Sign in'}</button></p></div></div>}
  </div>
}
