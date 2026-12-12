# Backend Test Report

Execution date: 2026-12-12

Command:

```bash
cd backend
pytest -q
```

Result from the latest run:

```text
25 passed in 6.49s
```

Coverage includes authentication, duplicate account handling, role-based event access, event CRUD, duplicate event codes, event search, seat inventory, booking totals, booking ownership, cancellation rules, and inventory restoration.

The frontend test suite and production build have not yet been executed because npm package installation could not complete in the current offline execution environment. Run `npm install`, `npm test`, and `npm run build` in the frontend directory before submission and append the actual results here.
