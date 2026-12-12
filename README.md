# Event Ticket Booking System

A full-stack event ticket booking application built with FastAPI, PostgreSQL, SQLAlchemy, React, TypeScript and Tailwind CSS. The project is developed with a test-first workflow and focuses on safe ticket inventory management, role-based access control and clear API contracts.

## Features

- User registration, secure password hashing and JWT authentication
- User and administrator roles; administrator promotion is an explicit operator action
- Event creation, editing, deletion and seat additions (admin only)
- Upcoming event discovery and filtering by name, venue, category, date range and ticket price
- Ticket booking with atomic seat reservation to prevent overselling
- Booking history, booking-time price snapshots and cancellation with seat restoration
- Cancellation ownership checks, duplicate-cancellation protection and event-start cutoff
- Swagger API documentation at `/docs`

## Technology

| Area | Stack |
|---|---|
| Backend | Python, FastAPI, SQLAlchemy 2 |
| Database | PostgreSQL 16 |
| Authentication | JWT, Argon2 password hashing |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend tests | pytest, FastAPI TestClient, isolated SQLite test database |
| Frontend tests | Vitest, React Testing Library |

## Prerequisites

- Python 3.11 or newer
- Node.js 20 or newer and npm
- Docker Desktop / Docker Engine (or a local PostgreSQL 16 instance)

## Run locally

### 1. Start PostgreSQL

From the repository root:

```bash
docker compose up -d db
```

### 2. Configure and run the backend

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Set a unique, long `JWT_SECRET_KEY` in `backend/.env` before using the app beyond local development. Then run:

```bash
uvicorn app.main:app --reload
```

API: `http://localhost:8000`  
Swagger: `http://localhost:8000/docs`

Register an account through the UI or API. To grant administrator access to an existing account, run this from `backend/`:

```bash
python scripts/make_admin.py
```

The script asks for the registered email address. Public registration never accepts a role, so users cannot self-assign administrator privileges.

### 3. Run the frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). Set `VITE_API_URL` if the API is hosted somewhere other than `http://localhost:8000`.

## Run tests

Backend tests use a fresh in-memory SQLite database per test; the application itself uses PostgreSQL when configured through `DATABASE_URL`.

```bash
cd backend
pytest -q
```

Frontend:

```bash
cd frontend
npm install
npm test
npm run build
```

## API overview

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register user |
| POST | `/api/auth/login` | Public | Obtain JWT |
| GET | `/api/auth/me` | Authenticated | Current profile |
| GET | `/api/events` | Public | Upcoming events |
| GET | `/api/events/search` | Public | Search and filter |
| POST | `/api/events` | Admin | Create event |
| PUT | `/api/events/{id}` | Admin | Update event |
| DELETE | `/api/events/{id}` | Admin | Delete event |
| POST | `/api/events/{id}/add-seats` | Admin | Add inventory |
| POST | `/api/events/{id}/book` | Authenticated | Book tickets |
| GET | `/api/bookings/me` | Authenticated | Current user's bookings |
| POST | `/api/bookings/{id}/cancel` | Booking owner | Cancel booking |

## Business rules and design decisions

- Event codes are unique at the database level. Conflicts return HTTP 409.
- Ticket quantities must be positive integers. Requests exceeding inventory return HTTP 409 without reducing seats.
- Booking is performed through a conditional SQL update (`seats_available >= requested`) so concurrent requests cannot oversell the same inventory.
- Booking total is stored as a decimal snapshot of the event ticket price at booking time.
- Cancellation is restricted to the booking owner, can occur once, and is rejected after the event starts. Successful cancellation restores inventory.
- Passwords are hashed with Argon2. JWTs are signed using a configurable secret.
- Registration always creates a normal user. Administrator privileges are granted out-of-band by an operator.

## Test report

Latest backend test run during development: **25 passed** (`cd backend && pytest -q`). See [backend/TEST_REPORT.md](backend/TEST_REPORT.md) for the recorded result and coverage summary.

The frontend test suite and production build have not yet been executed because npm package installation could not complete in the current offline execution environment. Run `npm install`, `npm test`, and `npm run build` in the frontend directory before submission and update the report with the actual results.

## Screenshots

Add final screenshots of the event discovery page, authentication, booking history and administrator interface to `screenshots/` before submission.

## My AI Usage

AI assistant: ChatGPT (OpenAI).

I use ChatGPT as a development assistant to clarify requirements, plan the architecture, identify edge cases, draft test cases, review implementation decisions, debug failures, and improve documentation. I review and run the generated suggestions, make the final implementation decisions, and remain responsible for understanding and validating the code.

Reflection: AI assistance can speed up requirement analysis and expose edge cases that are easy to miss. It does not replace engineering judgment. I verify behavior through automated tests, inspect the code, and use Git commits to keep the development process reviewable. I also check AI-generated code for security, correctness and maintainability rather than accepting it without review.

This section should be updated with the actual tools and sessions used during the assessment. The assessment requires complete, unedited AI conversation exports in `prompts/`. Add the original ChatGPT export(s) here before submission; do not replace original exports with summaries. Redact credentials, personal information and local paths where needed.

## Git and commit history

Use small commits that show the Red-Green-Refactor sequence. For every AI-assisted commit, append the required co-author trailer, for example:

```text
Co-authored-by: ChatGPT <AI@users.noreply.github.com>
```

The repository must be newly created for this assessment. Do not reuse a previous kata repository.
