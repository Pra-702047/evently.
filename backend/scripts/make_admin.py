"""Promote an existing account to administrator. Run from backend/: python scripts/make_admin.py"""
from sqlalchemy import select
from app.core.database import SessionLocal
from app.models.user import User

email = input("Existing account email to promote: ").strip().lower()
with SessionLocal() as db:
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        raise SystemExit("No account found. Register the account first.")
    user.role = "admin"
    db.commit()
    print(f"Administrator role granted to {user.email}.")
