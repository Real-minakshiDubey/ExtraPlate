from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import require_role
from app.database import engine
from app.models import Organisation, OrgStatus, Role, User

router = APIRouter(tags=["organisations"])


class OrgIn(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    address: str = Field(min_length=5, max_length=300)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    capacity: int = Field(gt=0, le=100000)  # kitne meals le sakte hain
    accepted_food: Literal["veg", "non_veg", "both"]


class OrgOut(OrgIn):
    id: int
    status: OrgStatus


class StatusIn(BaseModel):
    status: Literal["approved", "rejected"]


def to_out(org: Organisation) -> OrgOut:
    return OrgOut.model_validate(org, from_attributes=True)


@router.post("/organisations", response_model=OrgOut, status_code=201)
def create_org(data: OrgIn, user: User = Depends(require_role(Role.ngo))):
    with Session(engine) as db:
        org = Organisation(user_id=user.id, **data.model_dump())
        db.add(org)
        try:
            db.commit()
        except IntegrityError:
            raise HTTPException(409, "Organisation already submitted")
        db.refresh(org)
        return to_out(org)


@router.get("/admin/organisations", response_model=list[OrgOut])
def list_orgs(status: OrgStatus = OrgStatus.pending,
              user: User = Depends(require_role(Role.admin))):
    with Session(engine) as db:
        query = select(Organisation).where(Organisation.status == status)
        return [to_out(o) for o in db.scalars(query)]


@router.patch("/admin/organisations/{org_id}", response_model=OrgOut)
def set_status(org_id: int, data: StatusIn,
               user: User = Depends(require_role(Role.admin))):
    with Session(engine) as db:
        org = db.get(Organisation, org_id)
        if not org:
            raise HTTPException(404, "Organisation not found")
        org.status = OrgStatus(data.status)
        db.commit()
        db.refresh(org)
        return to_out(org)


# Claim API mein use hoga
def verified_ngo(user: User = Depends(require_role(Role.ngo))) -> Organisation:
    with Session(engine) as db:
        org = db.scalar(select(Organisation).where(Organisation.user_id == user.id))
    if not org or org.status != OrgStatus.approved:
        raise HTTPException(403, "NGO is not verified")
    return org

@router.get("/organisations/me", response_model=OrgOut | None)
def my_org(user: User = Depends(require_role(Role.ngo))):
    with Session(engine) as db:
        org = db.scalar(select(Organisation).where(Organisation.user_id == user.id))
        return to_out(org) if org else None