import hashlib
import hmac

from pydantic import BaseModel, Field
from app.auth import SECRET_KEY

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.auth import require_role
from app.database import engine
from app.models import (
    Claim,
    Donation,
    DonationStatus,
    Organisation,
    Pickup,
    Role,
    User,
    VolunteerStatus,
)

router = APIRouter(prefix="/pickups", tags=["pickups"])
volunteer = require_role(Role.volunteer)


def approved_volunteer(user: User = Depends(volunteer)) -> User:
    if user.volunteer_status != VolunteerStatus.approved:
        if user.volunteer_status == VolunteerStatus.rejected:
            raise HTTPException(403, "Your volunteer account was rejected")
        raise HTTPException(403, "Your volunteer account is waiting for admin approval")
    return user


def with_ngo():
    return (select(Donation, Organisation)
            .join(Claim, Claim.donation_id == Donation.id)
            .join(Organisation, Organisation.id == Claim.organisation_id))


@router.get("/open")
def open_pickups(user: User = Depends(approved_volunteer)):
    query = with_ngo().where(
        Donation.status == DonationStatus.claimed,
        Donation.deadline > datetime.now(timezone.utc))
    with Session(engine) as db:
        return [{"donation_id": d.id, "title": d.title, "quantity": d.quantity,
                 "deadline": d.deadline, "ngo": o.name}
                for d, o in db.execute(query)]


@router.get("/mine")
def my_pickups(user: User = Depends(volunteer)):
    query = (with_ngo()
             .join(Pickup, Pickup.donation_id == Donation.id)
             .where(Pickup.volunteer_id == user.id))
    with Session(engine) as db:
        return [{"donation_id": d.id, "title": d.title, "status": d.status,
                 "deadline": d.deadline, "pickup": d.address, "drop": o.address}
                for d, o in db.execute(query)]


@router.post("/{donation_id}/accept")
def accept(donation_id: int, user: User = Depends(approved_volunteer)):
    with Session(engine) as db:
        result = db.execute(update(Donation).where(
            Donation.id == donation_id,
            Donation.status == DonationStatus.claimed,
            Donation.deadline > datetime.now(timezone.utc),
        ).values(status=DonationStatus.assigned))
        if result.rowcount == 0:
            raise HTTPException(409, "Pickup not available")
        db.add(Pickup(donation_id=donation_id, volunteer_id=user.id))
        db.commit()
    return {"message": "Pickup assigned"}


@router.post("/{donation_id}/release")
def release(donation_id: int, user: User = Depends(volunteer)):
    mine = select(Pickup.donation_id).where(Pickup.volunteer_id == user.id)
    with Session(engine) as db:
        result = db.execute(update(Donation).where(
            Donation.id == donation_id,
            Donation.id.in_(mine),
            Donation.status == DonationStatus.assigned,
        ).values(status=DonationStatus.claimed))
        if result.rowcount == 0:
            raise HTTPException(409, "Cannot release this pickup")
        db.execute(delete(Pickup).where(Pickup.donation_id == donation_id))
        db.commit()
    return {"message": "Pickup released"}


def make_otp(pickup_id: int, stage: str) -> str:
    digest = hmac.new(SECRET_KEY.encode(), f"{pickup_id}:{stage}".encode(),
                      hashlib.sha256).hexdigest()
    return f"{int(digest, 16) % 1_000_000:06d}"


class OtpIn(BaseModel):
    otp: str = Field(pattern=r"^\d{6}$")


@router.get("/{donation_id}/otp")
def get_otp(donation_id: int,
            user: User = Depends(require_role(Role.donor, Role.ngo))):
    with Session(engine) as db:
        donation = db.get(Donation, donation_id)
        pickup = db.scalar(select(Pickup).where(Pickup.donation_id == donation_id))
        if donation and pickup:
            if (donation.donor_id == user.id
                    and donation.status == DonationStatus.assigned):
                return {"otp": make_otp(pickup.id, "picked_up")}
            ngo_user = db.scalar(
                select(Organisation.user_id)
                .join(Claim, Claim.organisation_id == Organisation.id)
                .where(Claim.donation_id == donation_id))
            if ngo_user == user.id and donation.status == DonationStatus.picked_up:
                return {"otp": make_otp(pickup.id, "delivered")}
    raise HTTPException(404, "OTP not available")


@router.post("/{donation_id}/confirm")
def confirm(donation_id: int, data: OtpIn, user: User = Depends(approved_volunteer)):
    now = datetime.now(timezone.utc)
    with Session(engine) as db:
        pickup = db.scalar(select(Pickup).where(
            Pickup.donation_id == donation_id,
            Pickup.volunteer_id == user.id).with_for_update())
        if not pickup:
            raise HTTPException(404, "Pickup not found")
        donation = db.get(Donation, donation_id)
        next_status = {
            DonationStatus.assigned: DonationStatus.picked_up,
            DonationStatus.picked_up: DonationStatus.delivered,
        }.get(donation.status)
        if not next_status or donation.deadline <= now:
            raise HTTPException(409, "Cannot confirm this pickup")
        if pickup.attempts >= 5:
            raise HTTPException(429, "Too many wrong attempts")
        if not hmac.compare_digest(data.otp, make_otp(pickup.id, next_status.value)):
            pickup.attempts += 1
            db.commit()
            raise HTTPException(400, "Wrong OTP")

        donation.status = next_status
        pickup.attempts = 0
        setattr(pickup, f"{next_status.value}_at", now)
        db.commit()
        return {"status": next_status.value}

class LocationIn(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


ACTIVE = [DonationStatus.assigned, DonationStatus.picked_up]


@router.post("/{donation_id}/location")
def send_location(donation_id: int, data: LocationIn,
                  user: User = Depends(approved_volunteer)):
    with Session(engine) as db:
        pickup = db.scalar(select(Pickup).where(
            Pickup.donation_id == donation_id, Pickup.volunteer_id == user.id))
        if not pickup or db.get(Donation, donation_id).status not in ACTIVE:
            raise HTTPException(409, "No active delivery")
        pickup.lat, pickup.lng = data.latitude, data.longitude
        pickup.location_at = datetime.now(timezone.utc)
        db.commit()
    return {"message": "Location updated"}


@router.get("/{donation_id}/track")
def track(donation_id: int, user: User = Depends(
        require_role(Role.donor, Role.ngo, Role.volunteer))):
    with Session(engine) as db:
        row = db.execute(with_ngo().where(Donation.id == donation_id)).first()
        pickup = db.scalar(select(Pickup).where(Pickup.donation_id == donation_id))
        if not row or not pickup or row[0].status not in ACTIVE:
            raise HTTPException(404, "Tracking not available")
        d, org = row
        if user.id not in (d.donor_id, org.user_id, pickup.volunteer_id):
            raise HTTPException(404, "Tracking not available")
        live = None
        if pickup.lat is not None:
            live = {"lat": pickup.lat, "lng": pickup.lng, "at": pickup.location_at}
        return {"status": d.status, "volunteer": live,
                "donor": {"lat": d.latitude, "lng": d.longitude},
                "ngo": {"lat": org.latitude, "lng": org.longitude}}


@router.get("/admin/locked")
def list_locked_pickups(user: User = Depends(require_role(Role.admin))):
    with Session(engine) as db:
        rows = db.execute(
            select(Pickup, Donation)
            .join(Donation, Donation.id == Pickup.donation_id)
            .where(Pickup.attempts >= 5)
            .order_by(Pickup.donation_id)
        ).all()
        return [
            {
                "donation_id": d.id,
                "title": d.title,
                "status": d.status,
                "attempts": p.attempts,
                "volunteer_id": p.volunteer_id,
            }
            for p, d in rows
        ]


@router.post("/admin/{donation_id}/reset-attempts")
def reset_pickup_attempts(donation_id: int,
                          user: User = Depends(require_role(Role.admin))):
    with Session(engine) as db:
        pickup = db.scalar(select(Pickup).where(Pickup.donation_id == donation_id))
        if not pickup:
            raise HTTPException(404, "Pickup not found")
        pickup.attempts = 0
        db.commit()
    return {"message": "OTP attempts reset", "attempts": 0}

