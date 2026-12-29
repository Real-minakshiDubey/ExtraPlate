from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import require_role
from app.database import engine
from app.models import Donation, DonationStatus, Organisation, Role, User
from app.organisations import verified_ngo

from sqlalchemy import select, update
from app.models import Claim, Donation, DonationStatus, Organisation, Role, User

router = APIRouter(prefix="/donations", tags=["donations"])


class DonationBase(BaseModel):
    title: str = Field(min_length=2, max_length=150)
    quantity: int = Field(gt=0, le=100000)  # meals
    food_type: Literal["veg", "non_veg"]
    storage: Literal["room_temp", "refrigerated", "hot"]
    prepared_at: AwareDatetime
    deadline: AwareDatetime


class DonationIn(DonationBase):
    address: str = Field(min_length=5, max_length=300)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class DonationOut(DonationIn):
    id: int
    status: DonationStatus


class AvailableOut(DonationBase):  # claim se pehle exact address nahi
    id: int


@router.post("", response_model=DonationOut, status_code=201)
def create_donation(data: DonationIn,
                    user: User = Depends(require_role(Role.donor))):
    now = datetime.now(timezone.utc)
    if data.prepared_at > now or data.deadline <= now:
        raise HTTPException(400, "Check prepared time and deadline")
    with Session(engine) as db:
        donation = Donation(donor_id=user.id, **data.model_dump())
        db.add(donation)
        db.commit()
        db.refresh(donation)
        return DonationOut.model_validate(donation, from_attributes=True)


@router.get("/mine", response_model=list[DonationOut])
def my_donations(user: User = Depends(require_role(Role.donor))):
    with Session(engine) as db:
        db.execute(
            update(Donation)
            .where(
                Donation.donor_id == user.id,
                Donation.status.in_([DonationStatus.posted, DonationStatus.claimed]),
                Donation.deadline <= datetime.now(timezone.utc),
            )
            .values(status=DonationStatus.expired)
        )
        db.commit()
        query = select(Donation).where(Donation.donor_id == user.id)
        return [DonationOut.model_validate(d, from_attributes=True)
                for d in db.scalars(query)]


@router.get("/available", response_model=list[AvailableOut])
def available(org: Organisation = Depends(verified_ngo)):
    query = select(Donation).where(
        Donation.status == DonationStatus.posted,
        Donation.deadline > datetime.now(timezone.utc),
    )
    if org.accepted_food != "both":
        query = query.where(Donation.food_type == org.accepted_food)
    with Session(engine) as db:
        return [AvailableOut.model_validate(d, from_attributes=True)
                for d in db.scalars(query.order_by(Donation.deadline))]

@router.post("/{donation_id}/claim", response_model=DonationOut)
def claim(donation_id: int, org: Organisation = Depends(verified_ngo)):
    query = update(Donation).where(
        Donation.id == donation_id,
        Donation.status == DonationStatus.posted,
        Donation.deadline > datetime.now(timezone.utc),
        Donation.quantity <= org.capacity,
    )
    if org.accepted_food != "both":
        query = query.where(Donation.food_type == org.accepted_food)

    with Session(engine) as db:
        donation = db.scalar(
            query.values(status=DonationStatus.claimed).returning(Donation))
        if not donation:
            raise HTTPException(409, "Donation not available for your NGO")
        db.add(Claim(donation_id=donation.id, organisation_id=org.id))
        db.commit()
        db.refresh(donation)
        return DonationOut.model_validate(donation, from_attributes=True)

@router.post("/{donation_id}/cancel", response_model=DonationOut)
def cancel(donation_id: int, user: User = Depends(require_role(Role.donor))):
    query = (
        update(Donation)
        .where(
            Donation.id == donation_id,
            Donation.donor_id == user.id,  # sirf apni donation
            Donation.status.in_([DonationStatus.posted, DonationStatus.claimed]),
            Donation.deadline > datetime.now(timezone.utc),
        )
        .values(status=DonationStatus.cancelled)
        .returning(Donation)
    )
    with Session(engine) as db:
        donation = db.scalar(query)
        if not donation:
            raise HTTPException(409, "Cannot cancel this donation")
        db.commit()
        db.refresh(donation)
        return DonationOut.model_validate(donation, from_attributes=True)


@router.get("/claimed", response_model=list[DonationOut])
def claimed(org: Organisation = Depends(verified_ngo)):
    query = (select(Donation)
             .join(Claim, Claim.donation_id == Donation.id)
             .where(Claim.organisation_id == org.id))
    with Session(engine) as db:
        return [DonationOut.model_validate(d, from_attributes=True)
                for d in db.scalars(query)]