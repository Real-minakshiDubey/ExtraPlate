# ExtraPlate: Surplus Food Redistribution Platform

Donors post surplus food, admin-approved NGOs claim it, and admin-approved volunteers deliver it with OTP-confirmed handovers.

**Live demo:** https://extra-plate-rho.vercel.app
**API docs:** https://extraplate-api.onrender.com/docs

> The free backend sleeps when idle, so the first request can take about a minute. Please use dummy data only: email addresses are not verified.

## Features by role
- **Donor:** post and cancel donations, see suggested NGOs, share the pickup OTP
- **NGO:** edit profile, claim or give up food, share the delivery OTP, reject bad food
- **Volunteer:** accept or release pickups, confirm handovers, share live location, get directions
- **Admin:** approve NGOs and volunteers, close stuck deliveries, reset locked OTPs

**Also:** map pin with search and GPS, address filled from the pin, automatic expiry, login attempt limits, and protection against two NGOs claiming the same food.

## Tech stack
React (Vite), FastAPI, SQLAlchemy, Alembic, PostgreSQL, Leaflet, OpenStreetMap and Nominatim, pytest. Hosted on Vercel, Render and Neon.

## Donation lifecycle
```mermaid
stateDiagram-v2
    [*] --> posted
    posted --> claimed
    claimed --> posted : NGO gives up
    claimed --> assigned : volunteer accepts
    assigned --> claimed : volunteer releases
    assigned --> picked_up : donor OTP
    picked_up --> delivered : NGO OTP
    picked_up --> rejected : NGO or admin
    posted --> cancelled
    claimed --> cancelled
    posted --> expired
    claimed --> expired
    assigned --> expired
```

## NGO matching
NGOs are filtered by approval, food type, total capacity, distance (25 km) and time, then ranked by 70% closeness and 30% fairness. The ranking is a suggestion; eligible NGOs claim first come, first served.

### Simulation results (30 runs of 200 donations)
| Measure | Nearest first | ExtraPlate |
|---|---|---|
| Jain's fairness index | 0.65 | 0.74 |
| Average distance (km) | 6.42 | 6.59 |
| Donations matched | 84.87% | 84.87% |

The data is simulated and assumes the top-ranked NGO receives each donation. Reproduce with `python evaluate.py`.

## Run locally
Create `.env` in the root folder with `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` and `SECRET_KEY`.

```bash
docker compose up -d
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
python -m app.create_admin
uvicorn app.main:app --reload
```

In a second terminal:
```bash
cd frontend
npm install
npm run dev
```

## Tests
Create a database named `extraplate_test`, then run `python -m pytest -v` inside `backend`.

## Limitations
- No email verification, and approval is a manual admin decision
- Distance is straight-line, not road distance
- Login attempt limits assume a single server process
- The app cannot certify that food is safe
