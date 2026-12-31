from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.auth import require_role
from app.database import engine
from app.matching import MAX_KM, distance_km, rank
from app.models import Claim, Donation, DonationStatus, Organisation, OrgStatus, Role, User
from app.organisations import verified_ngo

ACTIVE_CLAIM_STATUSES = [
    DonationStatus.claimed,
    DonationStatus.assigned,
    DonationStatus.picked_up,
]


def expire_overdue_donations() -> int:
    now = datetime.now(timezone.utc)
    with Session(engine) as db:
        result = db.execute(
            update(Donation)
            .where(
                Donation.status.in_([
                    DonationStatus.posted,
                    DonationStatus.claimed,
                    DonationStatus.assigned,
                ]),
                Donation.deadline <= now,
            )
            .values(status=DonationStatus.expired)
        )
        db.commit()
        return result.rowcount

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
                Donation.status.in_([DonationStatus.posted, DonationStatus.claimed,
                     DonationStatus.assigned]),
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
        rows = db.scalars(query.order_by(Donation.deadline)).all()
        return [
            AvailableOut.model_validate(d, from_attributes=True)
            for d in rows
            if distance_km(d.latitude, d.longitude, org.latitude, org.longitude) <= MAX_KM
        ]


@router.post("/{donation_id}/claim", response_model=DonationOut)
def claim(donation_id: int, org: Organisation = Depends(verified_ngo)):
    now = datetime.now(timezone.utc)
    with Session(engine) as db:
        # Lock this NGO's row so concurrent claims by the same NGO serialize.
        locked_org = db.scalar(
            select(Organisation)
            .where(Organisation.id == org.id)
            .with_for_update()
        )
        if not locked_org or locked_org.status != OrgStatus.approved:
            raise HTTPException(409, "Organisation is not approved to claim donations")

        target = db.get(Donation, donation_id)
        if not target or target.status != DonationStatus.posted or target.deadline <= now:
            raise HTTPException(409, "Donation not available for your NGO")

        if locked_org.accepted_food != "both" and target.food_type != locked_org.accepted_food:
            raise HTTPException(409, "This donation does not match your accepted food type")

        km = distance_km(
            target.latitude, target.longitude,
            locked_org.latitude, locked_org.longitude,
        )
        if km > MAX_KM:
            raise HTTPException(
                409,
                f"Donation is {km:.1f} km away, beyond the {MAX_KM} km limit",
            )

        active_qty = db.scalar(
            select(func.coalesce(func.sum(Donation.quantity), 0))
            .join(Claim, Claim.donation_id == Donation.id)
            .where(
                Claim.organisation_id == locked_org.id,
                Donation.status.in_(ACTIVE_CLAIM_STATUSES),
                Donation.deadline > now,
            )
        )
        if active_qty + target.quantity > locked_org.capacity:
            remaining = max(locked_org.capacity - active_qty, 0)
            raise HTTPException(
                409,
                f"Exceeds your capacity ({active_qty} active + {target.quantity} requested > {locked_org.capacity}; {remaining} remaining)",
            )

        # Conditional update keeps two NGOs from claiming the same donation.
        query = update(Donation).where(
            Donation.id == donation_id,
            Donation.status == DonationStatus.posted,
            Donation.deadline > now,
            Donation.quantity <= locked_org.capacity,
        )
        if locked_org.accepted_food != "both":
            query = query.where(Donation.food_type == locked_org.accepted_food)

        donation = db.scalar(
            query.values(status=DonationStatus.claimed).returning(Donation)
        )
        if not donation:
            raise HTTPException(409, "Donation not available for your NGO")

        db.add(Claim(donation_id=donation.id, organisation_id=locked_org.id))
        db.commit()
        db.refresh(donation)
        return DonationOut.model_validate(donation, from_attributes=True)


@router.post("/{donation_id}/unclaim", response_model=DonationOut)
def unclaim(donation_id: int, org: Organisation = Depends(verified_ngo)):
    with Session(engine) as db:
        claim_row = db.scalar(
            select(Claim).where(
                Claim.donation_id == donation_id,
                Claim.organisation_id == org.id,
            )
        )
        if not claim_row:
            raise HTTPException(409, "You have not claimed this donation")

        donation = db.scalar(
            update(Donation)
            .where(
                Donation.id == donation_id,
                Donation.status == DonationStatus.claimed,
            )
            .values(status=DonationStatus.posted)
            .returning(Donation)
        )
        if not donation:
            raise HTTPException(
                409,
                "Cannot give up this claim after a volunteer has accepted it",
            )

        db.execute(
            delete(Claim).where(
                Claim.donation_id == donation_id,
                Claim.organisation_id == org.id,
            )
        )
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

@router.get("/{donation_id}/matches")
def matches(donation_id: int, user: User = Depends(require_role(Role.donor))):
    now = datetime.now(timezone.utc)
    with Session(engine) as db:
        donation = db.get(Donation, donation_id)
        if not donation or donation.donor_id != user.id:
            raise HTTPException(404, "Donation not found")
        if donation.status != DonationStatus.posted or donation.deadline <= now:
            raise HTTPException(409, "Donation is not open")

        orgs = db.scalars(select(Organisation).where(
            Organisation.status == OrgStatus.approved)).all()
        received = dict(db.execute(
            select(Claim.organisation_id, func.sum(Donation.quantity))
            .join(Donation, Donation.id == Claim.donation_id)
            .where(Donation.status.not_in(
                [DonationStatus.cancelled, DonationStatus.expired,
                 DonationStatus.rejected]))
            .group_by(Claim.organisation_id)
        ).all())
        active = dict(db.execute(
            select(Claim.organisation_id, func.sum(Donation.quantity))
            .join(Donation, Donation.id == Claim.donation_id)
            .where(
                Donation.status.in_(ACTIVE_CLAIM_STATUSES),
                Donation.deadline > now,
            )
            .group_by(Claim.organisation_id)
        ).all())
        return rank(donation, orgs, received, now, active=active)


class RejectReasonIn(BaseModel):
    reason: str = Field(min_length=5, max_length=300)


class StuckDonationOut(DonationOut):
    reject_reason: str | None = None


@router.get("/admin/stuck-deliveries", response_model=list[StuckDonationOut])
def list_stuck_deliveries(user: User = Depends(require_role(Role.admin))):
    now = datetime.now(timezone.utc)
    with Session(engine) as db:
        query = (
            select(Donation)
            .where(
                Donation.status == DonationStatus.picked_up,
                Donation.deadline <= now,
            )
            .order_by(Donation.deadline)
        )
        return [
            StuckDonationOut.model_validate(d, from_attributes=True)
            for d in db.scalars(query)
        ]


@router.post("/admin/stuck-deliveries/{donation_id}/reject", response_model=StuckDonationOut)
def reject_stuck_delivery(
    donation_id: int,
    data: RejectReasonIn,
    user: User = Depends(require_role(Role.admin)),
):
    now = datetime.now(timezone.utc)
    with Session(engine) as db:
        donation = db.scalar(
            update(Donation)
            .where(
                Donation.id == donation_id,
                Donation.status == DonationStatus.picked_up,
                Donation.deadline <= now,
            )
            .values(status=DonationStatus.rejected, reject_reason=data.reason.strip())
            .returning(Donation)
        )
        if not donation:
            raise HTTPException(
                409,
                "Donation is not a stuck picked-up delivery past its deadline",
            )
        db.commit()
        db.refresh(donation)
        return StuckDonationOut.model_validate(donation, from_attributes=True)