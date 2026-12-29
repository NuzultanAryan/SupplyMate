from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .routers import agent, approvals, reports, auth, dashboard, inventory, orders, procurements, shipments, suppliers
from .routers import settings as settings_router

settings.validate_production_secrets()

app = FastAPI(title="SUPPLYMATE API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(shipments.router)
app.include_router(inventory.router)
app.include_router(suppliers.router)
app.include_router(orders.router)
app.include_router(procurements.router)
app.include_router(settings_router.router)
app.include_router(agent.router)
app.include_router(approvals.router)
app.include_router(reports.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "ai_mode": "live" if settings.gemini_api_key else "demo"}
