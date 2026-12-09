# PropertySphere — Property Listings, Rental Lifecycle & Facility Management Platform

PropertySphere is a modular full-stack real estate platform built for property owners, brokers, prospective tenants, active tenants, facility managers, and system administrators.

## Architecture Overview

- **Frontend Gateway (`/` — Port 3000)**: Next.js App Router, React 19, TypeScript, Tailwind CSS, TanStack Query, Zod.
- **Core Business API (`services/api` — Port 4000)**: Node.js, Express 5, Zod validation, JWT access/refresh tokens with revocation, RBAC + resource ownership enforcement, PostgreSQL (`pg`), Redis + BullMQ retry-safe notifications.
- **Analytics & Geospatial Service (`services/analytics` — Port 8000)**: Python 3, FastAPI, Pydantic v2, WGS-84 Haversine distance & bounding-box search, occupancy/yield/arrears/valuation analytics & benchmark.
- **Relational Database (`database/`)**: PostgreSQL 16 migrations with `btree_gist` exclusion constraint guaranteeing **zero overlapping `ACTIVE` leases on any unit**.

## Core Business Rules & Capstone Guarantees

1. **No Overlapping Active Leases**: Enforced both in the PostgreSQL `no_overlapping_active_leases` GiST exclusion constraint and in the API transaction boundary (`409 OVERLAPPING_ACTIVE_LEASE`).
2. **Approval + Contract Before Tenancy**: Unapproved applications or unsigned leases cannot become active tenancies (`400 CONTRACT_REQUIREMENTS_INCOMPLETE`).
3. **Idempotent Rent Payments**: Duplicate payment requests or retried webhooks with the same `idempotencyKey` replay cleanly without double-charging.
4. **Strict Document Isolation**: Lease agreements and owner inspection records enforce server-side ownership and lease-party checks (`403 DOCUMENT_ACCESS_DENIED`).

## Local Setup & Run Commands

```bash
# 1. Install dependencies
npm install
cd services/api && npm install && cd ../..
pip install -r services/analytics/requirements.txt

# 2. Configure environment (copy placeholders, never commit .env)
cp .env.example .env

# 3. Run Next.js frontend + unified API locally on http://localhost:3000
npm run dev

# 4. Run standalone Express API (port 4000) & FastAPI Analytics (port 8000)
cd services/api && npm run dev
cd services/analytics && uvicorn main:app --port 8000

# 5. Or run the full 6-container stack with PostgreSQL & Redis
docker compose up --build
```

## Automated Test Suites

```bash
# Unified Domain & Workflow Tests (Vitest)
npm test

# Express API & Security Integration Tests (Vitest + Supertest)
cd services/api && npm test

# Python FastAPI Analytics & Geospatial Tests (Pytest)
pytest services/analytics/test_analytics.py -v
```

## Demo Personas (Password: `Demo@1234`)

- `owner@propertysphere.dev` (`property_owner`)
- `broker@propertysphere.dev` (`broker`)
- `prospect@propertysphere.dev` (`prospective_tenant`)
- `tenant@propertysphere.dev` (`active_tenant`)
- `facility@propertysphere.dev` (`facility_manager`)
- `admin@propertysphere.dev` (`admin`)

## Documentation & Sandbox Disclosures

- **Architecture & ER Diagrams**: [docs/diagrams/architecture.md](docs/diagrams/architecture.md)
- **OpenAPI & Postman**: [docs/api/openapi.yaml](docs/api/openapi.yaml) | [docs/api/PropertySphere.postman_collection.json](docs/api/PropertySphere.postman_collection.json)
- **15 Assessments Matrix**: [docs/assessments/ASSESSMENTS.md](docs/assessments/ASSESSMENTS.md)
- **Incident Simulation**: [docs/incident-simulation.md](docs/incident-simulation.md)
- **Backup & Restore**: [database/backup_restore.ps1](database/backup_restore.ps1) | [database/backup_restore.sh](database/backup_restore.sh)
- **Sandbox Services**: Payment execution, e-signature envelopes (`SIGNED_SANDBOX`), object storage keys, and email/SMS notifications operate in non-legally-binding synthetic sandbox mode for safe assessment testing. On Netlify serverless hosting without external Postgres/Express env vars, Next.js routes run the full TypeScript domain engine over serverless storage.
