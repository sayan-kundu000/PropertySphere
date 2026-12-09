"""Pytest & HTTPX Verification Suite for FastAPI Analytics & Geospatial Service (Assessments 05 & 06)."""

from fastapi.testclient import TestClient

from main import app, haversine_km

client = TestClient(app)


def test_health_and_ready():
    r1 = client.get("/health")
    assert r1.status_code == 200
    assert r1.json()["status"] == "ok"
    assert "X-Request-ID" in r1.headers

    r2 = client.get("/ready")
    assert r2.status_code == 200
    assert r2.json()["ready"] is True


def test_portfolio_analytics_main_path():
    payload = {
        "property_name": "Emerald Heights",
        "estimated_market_value": 18000000,
        "target_cap_rate": 0.05,
        "operating_expense_ratio": 0.15,
        "units": [
            {"unit_id": "101", "status": "OCCUPIED", "monthly_rent": 45000, "area_sqft": 1200},
            {"unit_id": "102", "status": "OCCUPIED", "monthly_rent": 55000, "area_sqft": 1400},
            {"unit_id": "103", "status": "VACANT", "monthly_rent": 40000, "area_sqft": 1100},
            {"unit_id": "104", "status": "MAINTENANCE", "monthly_rent": 40000, "area_sqft": 1100},
        ],
        "rent_records": [
            {"amount_due": 45000, "amount_paid": 45000, "status": "PAID"},
            {"amount_due": 55000, "amount_paid": 15000, "status": "OVERDUE"},
        ],
        "maintenance_records": [
            {"estimated_cost": 12000, "actual_cost": 10000, "status": "RESOLVED"},
        ],
    }
    resp = client.post("/analytics/portfolio", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    # 2 occupied out of 3 active rentable units (4 - 1 maintenance) = 66.67%
    assert data["occupancy_rate_pct"] == 66.67
    assert data["annualized_gross_rent"] == 1200000.0
    assert data["total_arrears"] == 40000.0
    assert data["arrears_rate_pct"] == 40.0
    assert data["total_maintenance_cost"] == 10000.0
    assert data["gross_rental_yield_pct"] > 6.0


def test_portfolio_analytics_invalid_input_returns_422():
    resp = client.post(
        "/analytics/portfolio",
        json={
            "property_name": "X",
            "estimated_market_value": -100,
            "units": [],
        },
    )
    assert resp.status_code == 422


def test_geospatial_search_and_haversine():
    # Bengaluru Indiranagar to Koramangala (~5 km) vs Mumbai (~840 km)
    d_local = haversine_km(12.9716, 77.6412, 12.9352, 77.6245)
    assert 3.0 < d_local < 7.0

    payload = {
        "origin_lat": 12.9716,
        "origin_lng": 77.6412,
        "radius_km": 20.0,
        "only_vacant": True,
        "properties": [
            {
                "id": "p1",
                "name": "Indiranagar Suites",
                "city": "Bengaluru",
                "property_type": "apartment",
                "latitude": 12.9716,
                "longitude": 77.6412,
                "min_rent": 45000,
                "avg_area_sqft": 1200,
                "vacant_units": 2,
                "total_units": 6,
                "bedrooms_available": [2, 3],
            },
            {
                "id": "p2",
                "name": "Mumbai Bay Lofts",
                "city": "Mumbai",
                "property_type": "studio",
                "latitude": 19.0607,
                "longitude": 72.8266,
                "min_rent": 70000,
                "avg_area_sqft": 900,
                "vacant_units": 1,
                "total_units": 4,
                "bedrooms_available": [1],
            },
        ],
    }
    resp = client.post("/geospatial/search", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["total_matched"] == 1
    assert body["results"][0]["id"] == "p1"
    assert body["results"][0]["distance_km"] == 0.0
    assert body["area_analytics"][0]["city"] == "Bengaluru"


def test_geospatial_boundary_invalid_coords_and_benchmark():
    bad = client.post(
        "/geospatial/search",
        json={"origin_lat": 95.0, "origin_lng": 77.0, "radius_km": 10, "properties": []},
    )
    assert bad.status_code == 422

    bench = client.get("/analytics/benchmark?iterations=100")
    assert bench.status_code == 200
    assert bench.json()["iterations"] == 100
    assert bench.json()["ops_per_sec"] > 0
