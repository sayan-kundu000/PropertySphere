"""PropertySphere FastAPI Analytics & Geospatial Search Service (Assessments 05 & 06)."""

from __future__ import annotations

import logging
import math
import time
import uuid
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("propertysphere.analytics")

app = FastAPI(
    title="PropertySphere Analytics & Geospatial API",
    version="1.0.0",
    description=(
        "Calculates portfolio occupancy, gross/net rental yield, arrears, maintenance cost ratios, "
        "cap-rate valuation indicators, and Haversine geospatial property search."
    ),
)

METRICS = {"requests_total": 0, "analytics_calls": 0, "geo_search_calls": 0}


@app.middleware("http")
async def add_correlation_and_metrics(request: Request, call_next):
    request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
    start = time.perf_counter()
    METRICS["requests_total"] += 1
    try:
        response = await call_next(request)
    except Exception as exc:  # pragma: no cover - defensive boundary
        logger.exception("Unhandled error request_id=%s path=%s", request_id, request.url.path)
        return JSONResponse(
            status_code=500,
            content={"error": "INTERNAL_ERROR", "message": "Analytics processing failed", "request_id": request_id},
        )
    elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Response-Time-Ms"] = str(elapsed_ms)
    return response


# ---------- Pydantic Schemas ----------


class UnitSnapshot(BaseModel):
    unit_id: str
    status: Literal["VACANT", "RESERVED", "OCCUPIED", "MAINTENANCE"]
    monthly_rent: float = Field(..., gt=0)
    area_sqft: int = Field(..., gt=0)


class RentRecord(BaseModel):
    amount_due: float = Field(..., gt=0)
    amount_paid: float = Field(..., ge=0)
    status: Literal["PENDING", "PARTIAL", "PAID", "OVERDUE"]


class MaintenanceRecord(BaseModel):
    estimated_cost: float = Field(..., ge=0)
    actual_cost: float = Field(..., ge=0)
    status: Literal["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"]


class PortfolioAnalyticsRequest(BaseModel):
    property_name: str = Field(..., min_length=2, max_length=180)
    estimated_market_value: float = Field(..., gt=0)
    target_cap_rate: float = Field(default=0.055, gt=0.01, le=0.25)
    operating_expense_ratio: float = Field(default=0.18, ge=0.0, le=0.6)
    units: list[UnitSnapshot] = Field(..., min_length=1)
    rent_records: list[RentRecord] = Field(default_factory=list)
    maintenance_records: list[MaintenanceRecord] = Field(default_factory=list)


class PortfolioAnalyticsResponse(BaseModel):
    property_name: str
    total_units: int
    occupied_units: int
    vacant_units: int
    maintenance_units: int
    occupancy_rate_pct: float
    annualized_gross_rent: float
    gross_rental_yield_pct: float
    net_rental_yield_pct: float
    total_billed_rent: float
    total_collected_rent: float
    total_arrears: float
    arrears_rate_pct: float
    total_maintenance_cost: float
    avg_maintenance_per_unit: float
    estimated_income_valuation: float
    valuation_delta_pct: float
    assumptions: list[str]


class GeoPropertyInput(BaseModel):
    id: str
    name: str
    city: str
    property_type: str
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    min_rent: float = Field(..., gt=0)
    avg_area_sqft: int = Field(..., gt=0)
    vacant_units: int = Field(..., ge=0)
    total_units: int = Field(..., gt=0)
    bedrooms_available: list[int] = Field(default_factory=list)


class GeoSearchRequest(BaseModel):
    origin_lat: float = Field(..., ge=-90.0, le=90.0)
    origin_lng: float = Field(..., ge=-180.0, le=180.0)
    radius_km: float = Field(default=25.0, ge=0.0, le=5000.0)
    city: Optional[str] = None
    property_type: Optional[str] = None
    max_rent: Optional[float] = Field(default=None, gt=0)
    min_bedrooms: Optional[int] = Field(default=None, ge=0)
    only_vacant: bool = False
    properties: list[GeoPropertyInput] = Field(..., min_length=1)

    @field_validator("city", "property_type")
    @classmethod
    def strip_optional_text(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned if cleaned else None


class GeoMatchedProperty(BaseModel):
    id: str
    name: str
    city: str
    property_type: str
    latitude: float
    longitude: float
    distance_km: float
    min_rent: float
    rent_per_sqft: float
    vacant_units: int
    total_units: int


class AreaAnalyticsSummary(BaseModel):
    city: str
    property_count: int
    avg_min_rent: float
    avg_rent_per_sqft: float
    total_vacant_units: int
    vacancy_rate_pct: float
    nearest_distance_km: float


class GeoSearchResponse(BaseModel):
    total_matched: int
    origin: dict[str, float]
    radius_km: float
    bounding_box: dict[str, float]
    results: list[GeoMatchedProperty]
    area_analytics: list[AreaAnalyticsSummary]


# ---------- Domain Computations ----------


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance on WGS-84 sphere approximation (R=6371 km)."""
    earth_radius_km = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(earth_radius_km * c, 3)


def bounding_box_degrees(lat: float, lng: float, radius_km: float) -> dict[str, float]:
    """Compute fast bounding-box limits prior to exact Haversine distance evaluation."""
    lat_delta = radius_km / 111.32
    cos_lat = max(math.cos(math.radians(lat)), 0.01)
    lng_delta = radius_km / (111.32 * cos_lat)
    return {
        "min_lat": round(max(-90.0, lat - lat_delta), 5),
        "max_lat": round(min(90.0, lat + lat_delta), 5),
        "min_lng": round(max(-180.0, lng - lng_delta), 5),
        "max_lng": round(min(180.0, lng + lng_delta), 5),
    }


def compute_portfolio_metrics(payload: PortfolioAnalyticsRequest) -> PortfolioAnalyticsResponse:
    total_units = len(payload.units)
    occupied_units = sum(1 for u in payload.units if u.status == "OCCUPIED")
    vacant_units = sum(1 for u in payload.units if u.status in {"VACANT", "RESERVED"})
    maintenance_units = sum(1 for u in payload.units if u.status == "MAINTENANCE")

    rentable_units = max(total_units - maintenance_units, 1)
    occupancy_rate = round((occupied_units / rentable_units) * 100.0, 2)

    annualized_gross_rent = round(sum(u.monthly_rent for u in payload.units if u.status == "OCCUPIED") * 12.0, 2)
    if annualized_gross_rent == 0:
        # Potential annual rent used strictly as fallback indicator if zero units occupied yet
        potential_annual_rent = sum(u.monthly_rent for u in payload.units) * 12.0
    else:
        potential_annual_rent = annualized_gross_rent

    gross_yield = round((annualized_gross_rent / payload.estimated_market_value) * 100.0, 2)

    total_billed = round(sum(r.amount_due for r in payload.rent_records), 2)
    total_collected = round(sum(min(r.amount_paid, r.amount_due) for r in payload.rent_records), 2)
    total_arrears = round(
        sum(max(r.amount_due - r.amount_paid, 0.0) for r in payload.rent_records if r.status in {"OVERDUE", "PARTIAL"}),
        2,
    )
    arrears_rate = round((total_arrears / total_billed) * 100.0, 2) if total_billed > 0 else 0.0

    total_maint = round(
        sum(m.actual_cost if m.actual_cost > 0 else m.estimated_cost for m in payload.maintenance_records), 2
    )
    avg_maint = round(total_maint / total_units, 2)

    operating_expenses = annualized_gross_rent * payload.operating_expense_ratio + total_maint
    net_operating_income = max(annualized_gross_rent - operating_expenses, 0.0)
    net_yield = round((net_operating_income / payload.estimated_market_value) * 100.0, 2)

    # Income-capitalized valuation benchmark
    valuation_base_noi = max(potential_annual_rent * (1.0 - payload.operating_expense_ratio) - total_maint, 0.0)
    estimated_income_val = round(valuation_base_noi / payload.target_cap_rate, 2)
    valuation_delta_pct = round(
        ((estimated_income_val - payload.estimated_market_value) / payload.estimated_market_value) * 100.0, 2
    )

    return PortfolioAnalyticsResponse(
        property_name=payload.property_name,
        total_units=total_units,
        occupied_units=occupied_units,
        vacant_units=vacant_units,
        maintenance_units=maintenance_units,
        occupancy_rate_pct=occupancy_rate,
        annualized_gross_rent=annualized_gross_rent,
        gross_rental_yield_pct=gross_yield,
        net_rental_yield_pct=net_yield,
        total_billed_rent=total_billed,
        total_collected_rent=total_collected,
        total_arrears=total_arrears,
        arrears_rate_pct=arrears_rate,
        total_maintenance_cost=total_maint,
        avg_maintenance_per_unit=avg_maint,
        estimated_income_valuation=estimated_income_val,
        valuation_delta_pct=valuation_delta_pct,
        assumptions=[
            "Occupancy divides OCCUPIED units by active rentable units (total minus MAINTENANCE).",
            f"Net yield applies {round(payload.operating_expense_ratio * 100, 1)}% operating expense ratio plus logged maintenance costs.",
            f"Income valuation uses direct capitalization at target cap rate {round(payload.target_cap_rate * 100, 2)}%.",
            "Arrears sum unpaid balances from OVERDUE and PARTIAL rent schedule records.",
        ],
    )


def execute_geo_search(payload: GeoSearchRequest) -> GeoSearchResponse:
    bbox = bounding_box_degrees(payload.origin_lat, payload.origin_lng, payload.radius_km)
    matches: list[GeoMatchedProperty] = []
    area_buckets: dict[str, list[tuple[GeoMatchedProperty, int]]] = {}

    for prop in payload.properties:
        if payload.city and prop.city.lower() != payload.city.lower():
            continue
        if payload.property_type and prop.property_type.lower() != payload.property_type.lower():
            continue
        if payload.max_rent is not None and prop.min_rent > payload.max_rent:
            continue
        if payload.only_vacant and prop.vacant_units == 0:
            continue
        if payload.min_bedrooms is not None and prop.bedrooms_available:
            if not any(b >= payload.min_bedrooms for b in prop.bedrooms_available):
                continue

        # Fast bounding-box gate before exact Haversine evaluation
        if not (bbox["min_lat"] <= prop.latitude <= bbox["max_lat"] and bbox["min_lng"] <= prop.longitude <= bbox["max_lng"]):
            continue

        dist_km = haversine_km(payload.origin_lat, payload.origin_lng, prop.latitude, prop.longitude)
        if dist_km > payload.radius_km:
            continue

        matched = GeoMatchedProperty(
            id=prop.id,
            name=prop.name,
            city=prop.city,
            property_type=prop.property_type,
            latitude=prop.latitude,
            longitude=prop.longitude,
            distance_km=dist_km,
            min_rent=prop.min_rent,
            rent_per_sqft=round(prop.min_rent / prop.avg_area_sqft, 2),
            vacant_units=prop.vacant_units,
            total_units=prop.total_units,
        )
        matches.append(matched)
        area_buckets.setdefault(prop.city, []).append((matched, prop.total_units))

    matches.sort(key=lambda item: (item.distance_km, item.min_rent))

    area_analytics: list[AreaAnalyticsSummary] = []
    for city_name, items in sorted(area_buckets.items()):
        count = len(items)
        total_vac = sum(x[0].vacant_units for x in items)
        total_u = sum(x[1] for x in items)
        area_analytics.append(
            AreaAnalyticsSummary(
                city=city_name,
                property_count=count,
                avg_min_rent=round(sum(x[0].min_rent for x in items) / count, 2),
                avg_rent_per_sqft=round(sum(x[0].rent_per_sqft for x in items) / count, 2),
                total_vacant_units=total_vac,
                vacancy_rate_pct=round((total_vac / max(total_u, 1)) * 100.0, 2),
                nearest_distance_km=min(x[0].distance_km for x in items),
            )
        )

    return GeoSearchResponse(
        total_matched=len(matches),
        origin={"latitude": payload.origin_lat, "longitude": payload.origin_lng},
        radius_km=payload.radius_km,
        bounding_box=bbox,
        results=matches,
        area_analytics=area_analytics,
    )


# ---------- Routes ----------


@app.get("/health")
def health():
    return {"status": "ok", "service": "propertysphere-analytics"}


@app.get("/ready")
def ready():
    return {"ready": True, "geospatial_engine": "wgs84_haversine", "analytics_engine": "pydantic_v2"}


@app.get("/metrics")
def metrics():
    return METRICS


@app.post("/analytics/portfolio", response_model=PortfolioAnalyticsResponse)
def portfolio_analytics(payload: PortfolioAnalyticsRequest):
    METRICS["analytics_calls"] += 1
    return compute_portfolio_metrics(payload)


@app.post("/geospatial/search", response_model=GeoSearchResponse)
def geospatial_search(payload: GeoSearchRequest):
    METRICS["geo_search_calls"] += 1
    if payload.radius_km < 0:  # pragma: no cover
        raise HTTPException(status_code=400, detail="radius_km must be non-negative")
    return execute_geo_search(payload)


@app.get("/analytics/benchmark")
def run_benchmark(iterations: int = 1000):
    if iterations < 1 or iterations > 20000:
        raise HTTPException(status_code=400, detail="iterations must be between 1 and 20000")
    sample = PortfolioAnalyticsRequest(
        property_name="Benchmark Tower",
        estimated_market_value=20000000,
        units=[
            UnitSnapshot(unit_id=f"u-{i}", status="OCCUPIED" if i % 4 != 0 else "VACANT", monthly_rent=42000, area_sqft=1100)
            for i in range(12)
        ],
        rent_records=[
            RentRecord(amount_due=42000, amount_paid=42000, status="PAID"),
            RentRecord(amount_due=42000, amount_paid=10000, status="OVERDUE"),
        ],
        maintenance_records=[MaintenanceRecord(estimated_cost=6500, actual_cost=6200, status="RESOLVED")],
    )
    t0 = time.perf_counter()
    for _ in range(iterations):
        compute_portfolio_metrics(sample)
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "iterations": iterations,
        "total_ms": elapsed_ms,
        "ops_per_sec": round(iterations / max(elapsed_ms / 1000.0, 0.0001), 1),
    }
