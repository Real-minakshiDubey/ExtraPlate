from datetime import timedelta
from math import asin, cos, radians, sin, sqrt

MAX_KM = 25
SPEED_KMPH = 20    # andaaza
HANDLING_MIN = 30  # andaaza


def distance_km(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = map(radians, (lat1, lon1, lat2, lon2))
    a = (sin((lat2 - lat1) / 2) ** 2
         + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2)
    return 2 * 6371 * asin(sqrt(a))


def rank(donation, orgs, received, now, active=None):
    active = active or {}
    matches = []
    for org in orgs:
        km = distance_km(donation.latitude, donation.longitude,
                         org.latitude, org.longitude)
        minutes = HANDLING_MIN + km / SPEED_KMPH * 60

        # Hard constraints
        if org.accepted_food not in (donation.food_type, "both"):
            continue
        if active.get(org.id, 0) + donation.quantity > org.capacity or km > MAX_KM:
            continue
        if now + timedelta(minutes=minutes) > donation.deadline:
            continue

        # Score: paas wala aur jise ab tak kam mila
        closeness = 1 - km / MAX_KM
        fairness = 1 / (1 + received.get(org.id, 0) / 100)
        score = 0.7 * closeness + 0.3 * fairness

        matches.append({"organisation_id": org.id, "name": org.name,
                        "distance_km": round(km, 1), "score": round(score, 3)})
    return sorted(matches, key=lambda m: m["score"], reverse=True)