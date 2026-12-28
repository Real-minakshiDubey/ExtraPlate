from typing import Literal
import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from fastapi import APIRouter, HTTPException
from pwdlib import PasswordHash
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import engine
from app.models import Role, User

router = APIRouter(prefix="/auth", tags=["auth"])
password_hash = PasswordHash.recommended()


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Literal["donor", "ngo", "volunteer"]  # admin signup band


class UserOut(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: Role


@router.post("/register", response_model=UserOut, status_code=201)
def register(data: RegisterIn):
    user = User(
        name=data.name,
        email=data.email.lower(),
        password_hash=password_hash.hash(data.password),
        role=Role(data.role),
    )
    with Session(engine) as db:
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            raise HTTPException(409, "Email already registered")
        db.refresh(user)
        return UserOut.model_validate(user, from_attributes=True)

SECRET_KEY = os.environ["SECRET_KEY"]
bearer = HTTPBearer()


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


@router.post("/login")
def login(data: LoginIn):
    with Session(engine) as db:
        user = db.scalar(select(User).where(User.email == data.email.lower()))
    if not user or not password_hash.verify(data.password, user.password_hash):
        raise HTTPException(401, "Wrong email or password")
    token = jwt.encode(
        {"sub": str(user.id), "exp": datetime.now(timezone.utc) + timedelta(hours=1)},
        SECRET_KEY,
        algorithm="HS256",
    )
    return {"access_token": token, "token_type": "bearer"}


def current_user(cred: HTTPAuthorizationCredentials = Depends(bearer)) -> User:
    try:
        payload = jwt.decode(cred.credentials, SECRET_KEY, algorithms=["HS256"])
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid or expired token")
    with Session(engine) as db:
        user = db.get(User, int(payload["sub"]))
    if not user:
        raise HTTPException(401, "User not found")
    return user


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return UserOut.model_validate(user, from_attributes=True)

def require_role(*roles: Role):
    def check(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(403, "Not allowed")
        return user

    return check


@router.get("/admin-test")
def admin_test(user: User = Depends(require_role(Role.admin))):
    return {"message": f"Hello admin {user.name}"}