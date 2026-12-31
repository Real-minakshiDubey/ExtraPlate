import random
from datetime import datetime, timedelta, timezone
from statistics import mean
from types import SimpleNamespace as NS

from app.matching import rank

NOW = datetime(2027, 1, 1, tzinfo=timezone.utc)


def point():
    return 23.49 + random.uniform(-0.15, 0.15), 80.11 + random.uniform(-0.15, 0.15)


def make_orgs(n=10):
    orgs = []
    for i in range(n):
        lat, lng = point()
        orgs.append(NS(id=i, name=f"NGO {i}", latitude=lat, longitude=lng,
                       capacity=random.randint(20, 100),
                       accepted_food=random.choice(["veg", "both"])))
    return orgs


def make_donations(n=200):
    donations = []
    for _ in range(n):
        lat, lng = point()
        donations.append(NS(latitude=lat, longitude=lng,
                            quantity=random.randint(5, 50),
                            food_type=random.choice(["veg", "veg", "non_veg"]),
                            deadline=NOW + timedelta(minutes=random.randint(30, 180))))
    return donations


def run(orgs, donations, method):
    received = {o.id: 0 for o in orgs}
    distances = []
    for d in donations:
        matches = rank(d, orgs, received, NOW)
        if not matches:
            continue
        if method == "ours":
            best = matches[0]
        else:
            best = min(matches, key=lambda m: m["distance_km"])
        received[best["organisation_id"]] += d.quantity
        distances.append(best["distance_km"])

    meals = list(received.values())
    total = sum(meals)
    return {
        "matched %": 100 * len(distances) / len(donations),
        "avg km": mean(distances),
        "fairness (0-1)": total ** 2 / (len(meals) * sum(x * x for x in meals)),
        "top NGO share %": 100 * max(meals) / total,
    }


results = {"nearest": [], "ours": []}
for seed in range(30):
    random.seed(seed)
    orgs, donations = make_orgs(), make_donations()
    for method in results:
        results[method].append(run(orgs, donations, method))

for method, runs in results.items():
    print(method, {k: round(mean(r[k] for r in runs), 2) for k in runs[0]})