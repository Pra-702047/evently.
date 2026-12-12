"""Promote an existing account to administrator.

Run from backend/:
    python scripts/make_admin.py --email user@example.com
"""

import argparse
import sys
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.models.user import User  # noqa: E402


def promote_user_to_admin(db: Session, email: str) -> User:
    """Grant administrator role to an existing registered user."""
    normalized = email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized))
    if user is None:
        raise ValueError("No account found. Register the account first.")
    user.role = "admin"
    db.commit()
    db.refresh(user)
    return user


def main() -> None:
    parser = argparse.ArgumentParser(description="Promote an existing user to administrator.")
    parser.add_argument("--email", help="Registered user email address")
    args = parser.parse_args()

    email = args.email if args.email else input("Existing account email to promote: ")
    with SessionLocal() as db:
        try:
            user = promote_user_to_admin(db, email)
        except ValueError as exc:
            raise SystemExit(str(exc)) from exc
        print(f"Administrator role granted to {user.email}.")


if __name__ == "__main__":
    main()
