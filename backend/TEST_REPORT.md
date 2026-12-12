# Test & Quality Report

Execution date: 2026-12-12

## Backend Verification

Commands executed from `backend/`:

```bash
ruff check app tests scripts alembic
black --check app tests scripts alembic
pytest -v --cov=app --cov-report=term-missing
```

Observed results:

- **Ruff lint**: All checks passed (`0` errors).
- **Black formatting**: `37` files checked, all formatted cleanly.
- **Pytest**: **41 passed, 2 skipped** in `21.93s`.
- **Coverage**: **98%** total statement coverage (`703` statements, `16` missed).
- **PostgreSQL integration tests** (`tests/test_postgres_integration.py`): **2 skipped** locally because `POSTGRES_TEST_URL` was not configured in the local environment (PostgreSQL 18 on `localhost:5432` requires local credentials not provided to the workspace). These tests run automatically against PostgreSQL 16 in `.github/workflows/ci.yml`.

## Frontend Verification

Commands executed from `frontend/`:

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

Observed results:

- **ESLint**: Passed (`0` errors, `0` warnings).
- **Prettier**: All matched files formatted cleanly.
- **TypeScript (`tsc --noEmit`)**: Passed (`0` errors).
- **Vitest + React Testing Library**: **5 passed** (`src/App.test.tsx`, `10.59s`).
- **Production build (`tsc -b && vite build`)**: Built in `1.97s` (`dist/index.html`, CSS `19.12 kB`, JS `272.05 kB`).
