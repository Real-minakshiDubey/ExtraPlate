from sqlalchemy import text
from app.database import engine
from fastapi import FastAPI
from app.auth import router as auth_router
from app.organisations import router as org_router
from app.donations import router as donation_router




app=FastAPI(title="ExtraPlate")
app.include_router(auth_router)
app.include_router(org_router)
app.include_router(donation_router)
@app.get('/health')
def health():
    return{'status':'ok'}

@app.get("/health/db")
def health_db():
    with engine.connect() as conn:
        version = conn.execute(text("SELECT PostGIS_Version()")).scalar()
    return {"database": "ok", "postgis": version}

