from getpass import getpass

from sqlalchemy.orm import Session

from app.auth import password_hash
from app.database import engine
from app.models import Role, User

email = input("Admin email: ").strip().lower()
password = getpass("Password (8+ characters): ")

if len(password) < 8:
    raise SystemExit("Password bahut chhota hai")

with Session(engine) as db:
    db.add(User(name="Admin", email=email,
                password_hash=password_hash.hash(password), role=Role.admin))
    db.commit()

print("Admin ban gaya")