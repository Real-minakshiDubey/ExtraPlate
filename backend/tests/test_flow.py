from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def user(name, role):
    data = {"email": f"{name}@example.com", "password": "password123"}
    client.post("/auth/register", json={**data, "name": name, "role": role})
    token = client.post("/auth/login", json=data).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def admin(name="adminuser"):
    headers = user(name, "donor")
    from sqlalchemy import select
    from sqlalchemy.orm import Session
    from app.database import engine
    from app.models import Role, User
    with Session(engine) as db:
        db.scalar(select(User).where(User.email == f"{name}@example.com")).role = Role.admin
        db.commit()
    return headers


def volunteer(name, approved=True):
    headers = user(name, "volunteer")
    if approved:
        from sqlalchemy import select
        from sqlalchemy.orm import Session
        from app.database import engine
        from app.models import User, VolunteerStatus
        with Session(engine) as db:
            db.scalar(
                select(User).where(User.email == f"{name}@example.com")
            ).volunteer_status = VolunteerStatus.approved
            db.commit()
    return headers


def ngo(name, capacity=50):
    headers = user(name, "ngo")
    org = client.post("/organisations", headers=headers, json={
        "name": name, "address": "Sihora, MP", "latitude": 23.49,
        "longitude": 80.11, "capacity": capacity, "accepted_food": "both"}).json()
    # test mein admin ki jagah seedha database se approve
    from sqlalchemy.orm import Session
    from app.database import engine
    from app.models import Organisation, OrgStatus
    with Session(engine) as db:
        db.get(Organisation, org["id"]).status = OrgStatus.approved
        db.commit()
    return headers


def donate(donor, quantity=5, latitude=23.49, longitude=80.11):
    now = datetime.now(timezone.utc)
    return client.post("/donations", headers=donor, json={
        "title": "Dal chawal", "quantity": quantity, "food_type": "veg",
        "storage": "hot", "address": "Sihora, MP",
        "latitude": latitude, "longitude": longitude,
        "prepared_at": (now - timedelta(minutes=10)).isoformat(),
        "deadline": (now + timedelta(hours=3)).isoformat()}).json()["id"]


def test_only_one_ngo_can_claim():
    food = donate(user("donor", "donor"))
    ngos = [ngo("ngoa"), ngo("ngob")]
    barrier = Barrier(2)

    def claim(headers):
        barrier.wait()  # dono ek saath
        return client.post(f"/donations/{food}/claim", headers=headers).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(claim, ngos)) == [200, 409]


def test_donor_cannot_claim():
    donor = user("donor", "donor")
    food = donate(donor)
    assert client.post(f"/donations/{food}/claim", headers=donor).status_code == 403


def test_otp_delivery_flow():
    donor, helper, org = user("donor", "donor"), volunteer("vol"), ngo("ngoa")
    food = donate(donor)
    client.post(f"/donations/{food}/claim", headers=org)
    client.post(f"/pickups/{food}/accept", headers=helper)

    def confirm(otp):
        return client.post(f"/pickups/{food}/confirm", headers=helper, json={"otp": otp})

    otp = client.get(f"/pickups/{food}/otp", headers=donor).json()["otp"]
    wrong = f"{(int(otp) + 1) % 1_000_000:06d}"
    assert confirm(wrong).status_code == 400
    assert confirm(otp).json() == {"status": "picked_up"}

    otp = client.get(f"/pickups/{food}/otp", headers=org).json()["otp"]
    assert confirm(otp).json() == {"status": "delivered"}


def test_total_capacity_blocks_over_limit_and_parallel_claims():
    donor = user("donor", "donor")
    org = ngo("ngoa", capacity=10)
    first = donate(donor, quantity=6)
    second = donate(donor, quantity=6)

    barrier = Barrier(2)

    def claim(food_id):
        barrier.wait()
        return client.post(f"/donations/{food_id}/claim", headers=org).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(claim, [first, second])) == [200, 409]


def test_total_capacity_counts_active_claims():
    donor = user("donor", "donor")
    org = ngo("ngoa", capacity=10)
    first = donate(donor, quantity=7)
    second = donate(donor, quantity=4)

    assert client.post(f"/donations/{first}/claim", headers=org).status_code == 200
    resp = client.post(f"/donations/{second}/claim", headers=org)
    assert resp.status_code == 409
    assert "capacity" in resp.json()["detail"].lower()


def test_distance_limit_hides_and_blocks_far_donations():
    donor = user("donor", "donor")
    org = ngo("ngoa")
    near = donate(donor, latitude=23.49, longitude=80.11)
    # ~1 degree latitude is ~111 km (> MAX_KM = 25)
    far = donate(donor, latitude=24.49, longitude=80.11)

    avail_ids = [d["id"] for d in client.get("/donations/available", headers=org).json()]
    assert near in avail_ids
    assert far not in avail_ids

    resp = client.post(f"/donations/{far}/claim", headers=org)
    assert resp.status_code == 409
    assert "km" in resp.json()["detail"].lower()


def test_unclaim_returns_donation_to_posted_and_allows_other_ngo():
    donor = user("donor", "donor")
    org_a = ngo("ngoa")
    org_b = ngo("ngob")
    food = donate(donor)

    assert client.post(f"/donations/{food}/claim", headers=org_a).status_code == 200
    # Another NGO cannot unclaim org_a's claim
    assert client.post(f"/donations/{food}/unclaim", headers=org_b).status_code == 409

    resp = client.post(f"/donations/{food}/unclaim", headers=org_a)
    assert resp.status_code == 200
    assert resp.json()["status"] == "posted"

    # Available again and org_b can claim it
    avail_ids = [d["id"] for d in client.get("/donations/available", headers=org_b).json()]
    assert food in avail_ids
    assert client.post(f"/donations/{food}/claim", headers=org_b).status_code == 200


def test_unclaim_refused_after_volunteer_accepts():
    donor = user("donor", "donor")
    helper = volunteer("vol")
    org = ngo("ngoa")
    food = donate(donor)

    assert client.post(f"/donations/{food}/claim", headers=org).status_code == 200
    assert client.post(f"/pickups/{food}/accept", headers=helper).status_code == 200

    resp = client.post(f"/donations/{food}/unclaim", headers=org)
    assert resp.status_code == 409
    assert "volunteer" in resp.json()["detail"].lower()


def test_auto_expiry_changes_only_eligible_statuses():
    from sqlalchemy.orm import Session
    from app.database import engine
    from app.donations import expire_overdue_donations
    from app.models import Donation, DonationStatus

    donor = user("donor", "donor")
    past = datetime.now(timezone.utc) - timedelta(minutes=5)

    ids = {}
    for label in ("posted", "claimed", "assigned", "picked_up", "delivered", "future_posted"):
        ids[label] = donate(donor)

    with Session(engine) as db:
        for status_name in ("posted", "claimed", "assigned", "picked_up", "delivered"):
            d = db.get(Donation, ids[status_name])
            d.status = DonationStatus(status_name)
            d.deadline = past
        db.commit()

    changed = expire_overdue_donations()
    assert changed == 3

    with Session(engine) as db:
        assert db.get(Donation, ids["posted"]).status == DonationStatus.expired
        assert db.get(Donation, ids["claimed"]).status == DonationStatus.expired
        assert db.get(Donation, ids["assigned"]).status == DonationStatus.expired
        assert db.get(Donation, ids["picked_up"]).status == DonationStatus.picked_up
        assert db.get(Donation, ids["delivered"]).status == DonationStatus.delivered
        assert db.get(Donation, ids["future_posted"]).status == DonationStatus.posted


def test_pending_volunteer_cannot_accept():
    donor = user("donor", "donor")
    org = ngo("ngoa")
    pending_vol = volunteer("pendingvol", approved=False)
    food = donate(donor)

    assert client.post(f"/donations/{food}/claim", headers=org).status_code == 200
    assert client.get("/pickups/open", headers=pending_vol).status_code == 403
    assert client.post(f"/pickups/{food}/accept", headers=pending_vol).status_code == 403
    assert client.post(
        f"/pickups/{food}/confirm", headers=pending_vol, json={"otp": "123456"}
    ).status_code == 403
    assert client.post(
        f"/pickups/{food}/location",
        headers=pending_vol,
        json={"latitude": 23.49, "longitude": 80.11},
    ).status_code == 403


def test_admin_stuck_deliveries_list_and_reject():
    from sqlalchemy.orm import Session
    from app.database import engine
    from app.models import Donation, DonationStatus

    donor = user("donor", "donor")
    adm = admin()
    food = donate(donor)

    with Session(engine) as db:
        d = db.get(Donation, food)
        d.status = DonationStatus.picked_up
        d.deadline = datetime.now(timezone.utc) - timedelta(minutes=10)
        db.commit()

    # Non-admin denied
    assert client.get("/donations/admin/stuck-deliveries", headers=donor).status_code == 403

    stuck = client.get("/donations/admin/stuck-deliveries", headers=adm).json()
    assert [d["id"] for d in stuck] == [food]

    resp = client.post(
        f"/donations/admin/stuck-deliveries/{food}/reject",
        headers=adm,
        json={"reason": "Volunteer unreachable past deadline"},
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "rejected"
    assert resp.json()["reject_reason"] == "Volunteer unreachable past deadline"

    assert client.get("/donations/admin/stuck-deliveries", headers=adm).json() == []


def test_admin_reset_otp_lockout():
    donor = user("donor", "donor")
    helper = volunteer("vol")
    org = ngo("ngoa")
    adm = admin()
    food = donate(donor)

    client.post(f"/donations/{food}/claim", headers=org)
    client.post(f"/pickups/{food}/accept", headers=helper)

    otp = client.get(f"/pickups/{food}/otp", headers=donor).json()["otp"]
    wrong = f"{(int(otp) + 1) % 1_000_000:06d}"

    for _ in range(5):
        assert client.post(
            f"/pickups/{food}/confirm", headers=helper, json={"otp": wrong}
        ).status_code == 400

    assert client.post(
        f"/pickups/{food}/confirm", headers=helper, json={"otp": otp}
    ).status_code == 429

    # Non-admin denied
    assert client.get("/pickups/admin/locked", headers=donor).status_code == 403
    assert client.post(
        f"/pickups/admin/{food}/reset-attempts", headers=donor
    ).status_code == 403

    locked = client.get("/pickups/admin/locked", headers=adm).json()
    assert [p["donation_id"] for p in locked] == [food]

    reset = client.post(f"/pickups/admin/{food}/reset-attempts", headers=adm)
    assert reset.status_code == 200
    assert reset.json()["attempts"] == 0

    assert client.post(
        f"/pickups/{food}/confirm", headers=helper, json={"otp": otp}
    ).json() == {"status": "picked_up"}


def test_login_lockout_after_5_failed_attempts():
    data = {"name": "Lock Test", "email": "lock@example.com", "password": "password123", "role": "donor"}
    assert client.post("/auth/register", json=data).status_code == 201

    bad = {"email": "lock@example.com", "password": "wrongpassword"}
    for _ in range(5):
        assert client.post("/auth/login", json=bad).status_code == 401

    # 6th attempt is blocked even with the right password
    good = {"email": "lock@example.com", "password": "password123"}
    assert client.post("/auth/login", json=good).status_code == 429


def test_matching_excludes_ngos_over_active_capacity():
    donor = user("donor", "donor")
    org = ngo("ngoa", capacity=10)
    first = donate(donor, quantity=7)
    too_big = donate(donor, quantity=5)
    fits = donate(donor, quantity=3)

    assert client.post(f"/donations/{first}/claim", headers=org).status_code == 200

    assert client.get(f"/donations/{too_big}/matches", headers=donor).json() == []
    fit_matches = client.get(f"/donations/{fits}/matches", headers=donor).json()
    assert len(fit_matches) == 1
    assert fit_matches[0]["name"] == "ngoa"