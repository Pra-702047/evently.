# Evently — Event Ticket Booking System

A full-stack Event Ticket Booking System built with FastAPI, PostgreSQL, SQLAlchemy 2, Alembic, React, TypeScript, Vite, and Tailwind CSS. Developed with Red-Green-Refactor discipline, strict atomic inventory guarantees, role-based access control, and clean layered architecture.

## Problem Statement

Online event ticketing systems must stay accurate under concurrent demand: two users attempting to reserve the last seat at the same moment must never oversell capacity, cancellations must restore seats at most once before an event begins, ticket prices must be preserved at booking time, and administrative operations must remain strictly isolated from standard user registration.

## Main Features

- **Authentication & RBAC**: Argon2 password hashing (`argon2-cffi`), JWT bearer tokens (`PyJWT`), strict Pydantic schemas (`extra="forbid"`), non-privileged public registration, and out-of-band administrator promotion via CLI (`scripts/make_admin.py`).
- **Event Discovery & Search**: Public upcoming event catalog, single-event details view, and backend-powered multi-filter search by event name, venue, category, date range, and price range with SQL LIKE wildcard escaping and `X-Total-Count` pagination.
- **Atomic Ticket Booking & Cancellation**: Conditional SQL `UPDATE` statements prevent overselling and double-cancellation races, snapshot `unit_price` and `total_price` (`Numeric(10, 2)` / `Decimal`) at booking time, enforce ownership checks, and block bookings/cancellations once an event starts.
- **Admin Dashboard**: Protected admin interface for creating, editing, deleting (when booking history is empty), and adding seats to events across both upcoming and past events.
- **Database Migrations & DevOps**: Versioned Alembic migrations with DB-level `CHECK` constraints, multi-container Docker setup, GitHub Actions CI pipeline, and Render/Vercel deployment configs.

## Technology Stack

| Layer | Technology |
|---|---|
| Backend API | Python 3.11, FastAPI, Pydantic v2, pydantic-settings |
| Persistence | PostgreSQL 16+, SQLAlchemy 2, Alembic, psycopg 3 |
| Security | Argon2 (`argon2-cffi`), JWT (`PyJWT`), CORS middleware |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons |
| Testing | Pytest, pytest-cov, Vitest, React Testing Library |
| Quality & CI | Ruff, Black, ESLint, Prettier, GitHub Actions, Docker |

## Architecture Diagram

```mermaid
flowchart LR
  User["Browser / Client (React + TypeScript)"] -->|HTTPS + Bearer JWT| API["FastAPI Routes (auth, events, bookings, health)"]
  API --> Deps["Auth & RBAC Dependencies (get_current_user, require_admin)"]
  API --> Services["Domain Services (AuthService, EventService, BookingService)"]
  Services --> Repos["Repositories (UserRepo, EventRepo, BookingRepo)"]
  Repos --> DB[("PostgreSQL 16 (SQLAlchemy + Alembic)")]
```

## Database Schema

```mermaid
erDiagram
  users {
    int id PK
    string email UK
    string hashed_password
    string role
    datetime created_at
  }
  events {
    int id PK
    string event_code UK
    string name
    string venue
    string category
    datetime starts_at
    numeric ticket_price
    int total_seats
    int seats_available
    datetime created_at
    datetime updated_at
  }
  bookings {
    int id PK
    int user_id FK
    int event_id FK
    int tickets
    numeric unit_price
    numeric total_price
    datetime booked_at
    string status
    datetime cancelled_at
  }
  users ||--o{ bookings : places
  events ||--o{ bookings : receives
```

## Folder Structure

```text
event-ticket-booking/
├── .github/workflows/ci.yml      # Backend (with Postgres 16) & Frontend CI checks
├── .env.example                  # Root environment variable template
├── docker-compose.yml            # PostgreSQL + FastAPI + Nginx frontend stack
├── render.yaml                   # Render blueprint (Web Service + PostgreSQL)
├── backend/
│   ├── alembic/                  # Alembic env and versioned migrations
│   ├── alembic.ini
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py           # JWT auth and admin authorization dependencies
│   │   │   └── routes/           # health, auth, events, bookings routers
│   │   ├── core/                 # config, database, security, domain exceptions
│   │   ├── models/               # SQLAlchemy ORM models & CHECK constraints
│   │   ├── repositories/         # Data access and atomic SQL updates
│   │   ├── schemas/              # Pydantic request/response contracts
│   │   ├── services/             # Business logic and transaction boundaries
│   │   └── main.py               # FastAPI app factory and middleware wiring
│   ├── scripts/make_admin.py     # Operator CLI to promote an existing user to admin
│   ├── tests/                    # Auth, events, bookings, concurrency, migrations, Postgres tests
│   ├── Dockerfile
│   ├── pyproject.toml            # Ruff, Black, and Pytest configuration
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── src/
│   │   ├── components/           # Navbar, Modal, AuthModal, EventCard, EventFormModal, AddSeatsModal, ConfirmModal
│   │   ├── context/              # AuthContext with 401 session-expiration handling
│   │   ├── pages/                # DiscoverPage, EventDetailsPage, BookingsPage, AdminDashboardPage
│   │   ├── services/api.ts       # Typed fetch client + X-Total-Count + ApiError
│   │   ├── utils/format.ts       # Currency, timezone-safe dates, local-to-UTC helpers
│   │   └── App.test.tsx          # Vitest + React Testing Library integration tests
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── vercel.json
│   └── package.json
├── prompts/                      # Reserved for original unedited AI conversation exports
└── screenshots/                  # Reserved for live application screenshots
```

## API Documentation

Interactive OpenAPI docs are available at `/docs` when running the backend.

| Method | Endpoint | Access | Notes |
|---|---|---|---|
| `GET` | `/health` | Public | Health check (`{"status": "ok"}`) |
| `POST` | `/api/auth/register` | Public | Always creates `role="user"` (`extra="forbid"`) |
| `POST` | `/api/auth/login` | Public | Returns Bearer JWT |
| `GET` | `/api/auth/me` | Authenticated | Current user profile |
| `GET` | `/api/events` | Authenticated | Upcoming events (`limit`, `offset`, `X-Total-Count`) |
| `GET` | `/api/events/search` | Authenticated | Filter by `name`, `venue`, `category`, `date_from`, `date_to`, `min_price`, `max_price` |
| `GET` | `/api/events/{id}` | Authenticated | Single event details |
| `GET` | `/api/admin/events` | Admin | All events including past/started events |
| `POST` | `/api/events` | Admin | Create event (`409` on duplicate `event_code`) |
| `PUT` | `/api/events/{id}` | Admin | Update event metadata or capacity |
| `DELETE` | `/api/events/{id}` | Admin | Delete event (`409` if bookings exist) |
| `POST` | `/api/events/{id}/add-seats` | Admin | Atomically increments `seats_available` & `total_seats` |
| `POST` | `/api/events/{id}/book` | Authenticated | Atomic reservation + price snapshot |
| `GET` | `/api/bookings/me` | Authenticated | User's bookings with nested event summary (`X-Total-Count`) |
| `POST` | `/api/bookings/{id}/cancel` | Booking owner | Idempotent single cancellation before event start |

**Discovery Endpoint Access Decision**: `GET /api/events`, `GET /api/events/search`, and `GET /api/events/{id}` require a valid Bearer JWT (`Authenticated`), matching the assessment's `Events (Protected)` specification while keeping registration/login and `/health` public. The frontend prompts unauthenticated visitors to sign in or register before browsing live events.

## Environment Variables

| Variable | Description | Example / Default |
|---|---|---|
| `ENVIRONMENT` | `development`, `test`, or `production` | `development` |
| `DATABASE_URL` | SQLAlchemy connection string | `postgresql+psycopg://event_user:event_password@localhost:5432/event_booking` |
| `JWT_SECRET_KEY` | Signing secret (validated `>= 32` chars in `production`) | `replace-with-a-long-random-secret` |
| `JWT_ALGORITHM` | JWT algorithm | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token lifetime in minutes | `60` |
| `CORS_ORIGINS` | Comma-separated allowed browser origins | `http://localhost:5173,http://127.0.0.1:5173` |
| `AUTO_CREATE_TABLES` | Dev convenience bootstrap (`false` when using Alembic) | `false` |
| `VITE_API_URL` | Frontend API base URL | `http://localhost:8000` |

## Local Setup & Execution

### Option A: Local Python + Node + PostgreSQL

1. **PostgreSQL Setup**:
   Ensure PostgreSQL 16+ is running and create the database & role (or use Docker `docker compose up -d db`):
   ```sql
   CREATE USER event_user WITH PASSWORD 'event_password';
   CREATE DATABASE event_booking OWNER event_user;
   ```

2. **Backend Setup & Migrations**:
   ```bash
   cd backend
   python -m venv .venv
   # Windows PowerShell: .venv\Scripts\Activate.ps1
   # macOS/Linux: source .venv/bin/activate
   pip install -r requirements-dev.txt
   cp .env.example .env
   alembic upgrade head
   uvicorn app.main:app --reload
   ```

3. **Create an Admin Account**:
   Register an account via the UI or `POST /api/auth/register`, then promote it from `backend/`:
   ```bash
   python scripts/make_admin.py --email admin@example.com
   ```

4. **Frontend Setup**:
   ```bash
   cd frontend
   npm install
   cp .env.example .env
   npm run dev
   ```

### Option B: Full-Stack Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000` (`http://localhost:8000/docs`)

## Database Migrations

From `backend/` with `DATABASE_URL` configured:

- **Apply all migrations**: `alembic upgrade head`
- **Verify zero schema drift**: `alembic check`
- **Rollback one revision**: `alembic downgrade -1`
- **Rollback all tables**: `alembic downgrade base`

## Test Execution & Report

### Backend

```bash
cd backend
ruff check app tests scripts alembic
black --check app tests scripts alembic
pytest -v --cov=app --cov-report=term-missing
```

To also execute PostgreSQL integration and concurrency tests locally:

```bash
# PowerShell: $env:POSTGRES_TEST_URL="postgresql+psycopg://event_user:event_password@localhost:5432/event_booking_test"
pytest -v -m postgres
```

Latest observed backend run (`2026-12-12`): **41 passed, 2 skipped** (`test_postgres_integration.py` skipped locally without `POSTGRES_TEST_URL`), **98% coverage**, Ruff & Black clean.

### Frontend

```bash
cd frontend
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

Latest observed frontend run (`2026-12-12`): ESLint clean, Prettier clean, `tsc --noEmit` clean, **5 passed** (`vitest run`), production build succeeded (`vite build`).

See [backend/TEST_REPORT.md](backend/TEST_REPORT.md) for the complete verification log.

## Deployment (Render + Vercel)

1. **Backend & PostgreSQL (Render)**:
   - Use [render.yaml](render.yaml) to provision the `event-booking-db` PostgreSQL database and `event-booking-api` Python web service (`rootDir: backend`).
   - Set `CORS_ORIGINS` on Render to your deployed Vercel URL (e.g. `https://your-app.vercel.app`).
   - Start command runs `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`; health check probes `/health`.
2. **Frontend (Vercel)**:
   - Deploy `frontend/` with [frontend/vercel.json](frontend/vercel.json).
   - Set `VITE_API_URL` in Vercel environment variables to your Render backend URL.
3. **Post-deployment verification**:
   - Verify `/health` returns `200 {"status": "ok"}`, register a user, test booking/cancellation end-to-end, and confirm zero browser console or CORS errors.
   - *(Live deployment URLs are not listed yet because cloud hosting accounts/secrets are configured by the project owner.)*

## Screenshots

Captured from the running React + FastAPI + PostgreSQL application:

- **Event Discovery**: ![Main Page](screenshots/main%20page.png)
- **Event Details & Booking**: ![Event Details](screenshots/event.png)
- **Registration**: ![Registration](screenshots/Registration.png)
- **Login**: ![Login](screenshots/Login.png)
- **My Bookings**: ![My Bookings](screenshots/My%20Bookings%20page%20with%20a%20confirmed%20booking..png)
- **Admin Dashboard**: ![Admin Dashboard](screenshots/Admin%20dashbord.png)

## Engineering Decisions & Trade-offs

- **Atomic SQL `UPDATE` vs pessimistic `SELECT ... FOR UPDATE`**: `book_event` executes `UPDATE events SET seats_available = seats_available - :tickets WHERE id = :id AND starts_at > now AND seats_available >= :tickets`. PostgreSQL acquires a row-level lock during the `UPDATE` and evaluates the `WHERE` predicate against the latest committed row, preventing overselling under concurrency without deadlocks or complex retry loops.
- **`total_seats` + `seats_available` separation**: The baseline code rejected `PUT /api/events/{id}` whenever `seats_available < confirmed_bookings`, even though `seats_available` represents *remaining* seats rather than total capacity. Adding `total_seats` fixes that semantic conflict: reducing `total_seats` below confirmed bookings returns `409`, while adjusting `seats_available >= 0` recalculates `total_seats = confirmed + seats_available`.
- **UTC storage policy**: All timestamps are validated to be timezone-aware on input, normalized to UTC, and serialized in UTC.
- **JWT in `localStorage` vs `HttpOnly` cookies**: Chosen for straightforward cross-origin SPA deployment across Vercel (frontend) and Render (backend) without cross-site cookie SameSite issues, paired with strict Pydantic validation, no `dangerouslySetInnerHTML`, and automatic session clearing on `401`.
- **Known limitations**: Payment processing, email ticket delivery, and refresh-token revocation are out of scope for this assessment. Local Docker daemon was unavailable in this environment, so `docker compose up` has not been executed locally.

## My AI Usage

- **Tools used**:
  - **ChatGPT (OpenAI)**: Used during initial requirements analysis, architecture planning, and baseline project scaffolding.
  - **Google Gemini (Antigravity)**: Used for the full repository audit, SOLID refactoring, security hardening, Alembic migrations, concurrency/integration test design, frontend modularization, and CI/CD configuration.
- **How AI was used**:
  - Audited the baseline codebase to identify real defects (missing CORS middleware, non-atomic `add_seats` increment, `update_event` `seats_available` vs `total_seats` semantic mismatch, missing `GET /api/events/{id}`, unauthenticated discovery endpoints vs spec, and React `setState`-in-effect lint issues).
  - Drafted Red-Green-Refactor test cases (`pytest` and `vitest`), repository/service separation, Alembic migration scripts, and Docker/GitHub Actions templates.
  - Assisted with debugging local Windows Python/PostgreSQL/pgAdmin configuration.
- **Human review & verification**:
  - Every AI-generated change was reviewed manually, verified through automated test execution (`pytest`, `vitest`), static checks (`ruff`, `black`, `eslint`, `prettier`, `tsc`), and live PostgreSQL + browser testing (`screenshots/`).
- **Reflection**:
  - Using AI accelerated boilerplate generation, edge-case discovery, and multi-layer refactoring, while exposing subtle pitfalls (such as `scripts/make_admin.py` `sys.path` behavior and past-date UX when creating events) that required hands-on testing and engineering judgment. Treating AI as a pair programmer rather than an autopilot kept test coverage, security boundaries, and code maintainability high.
- **Conversation exports**: Complete, unedited AI session exports are stored in `prompts/`.
