# PropertySphere — Mandatory Assessments 01 to 15 Evidence Guide

| # | Assessment | Implementation Location | Key Engineering Decisions & Verification |
|---|---|---|---|
| 01 | Property Frontend | `src/app/**`, `src/components/**` | Next.js App Router, React 19, TypeScript, Tailwind CSS, TanStack Query, role switcher across all 6 portals. |
| 02 | Property Backend APIs | `services/api/src/app.ts`, `src/app/api/v1/[...path]/route.ts` | Modular REST endpoints with Zod validation, correlation `X-Request-ID`, clean error JSON without stack traces. |
| 03 | Property Relational Database | `database/migrations/001_init.sql`, `002_seed.sql` | PostgreSQL 16 schema with foreign keys, check constraints, composite indexes, and `btree_gist` non-overlap constraint. |
| 04 | Property Authorization | `src/lib/propertysphere/engine.ts`, `services/api/src/app.ts` | JWT access + refresh token rotation/revocation, RBAC middleware, resource-level lease/document ownership guards. |
| 05 | Python Property Analytics | `services/analytics/main.py` | FastAPI + Pydantic service calculating occupancy, gross/net yield, arrears, maintenance ratio, cap-rate valuation & benchmark. |
| 06 | FastAPI Geospatial Search | `services/analytics/main.py` | WGS-84 Haversine distance, bounding box pre-filter, radius/city/rent/bed filters, micro-market area analytics (`pytest` tested). |
| 07 | Rental Lifecycle Engine | `src/lib/propertysphere/engine.ts` | Inquiry -> Visit -> Application -> Approval -> Lease Draft -> E-Sign Sandbox -> Active Lease + auto rent schedules & escrow deposit. |
| 08 | Property Integrations | `services/api/src/app.ts`, `src/app/**` | Non-binding e-sign sandbox, idempotent payment sandbox + HMAC webhook check, object storage keys, notification log & SVG geo map. |
| 09 | Docker Property Stack | `docker-compose.yml`, `Dockerfile.frontend`, `services/api/Dockerfile`, `services/analytics/Dockerfile` | 6-service compose stack (Postgres, Redis, Analytics, Express API, BullMQ Worker, Next.js Web) with healthchecks. |
| 10 | Git Collaboration | `.github/`, `README.md`, `v1.0.0` | Structured commit history, protected branch governance, release tag `v1.0.0`, clean `.gitignore` excluding secrets & `.netlify`. |
| 11 | Property CI/CD | `.github/workflows/ci.yml` | GitHub Actions pipeline running Python pytest, Express Supertest, Frontend Vitest/typecheck/build, and Docker validation. |
| 12 | Property Workflow Testing | `tests/domain.test.ts`, `services/api/tests/api.test.ts`, `services/analytics/test_analytics.py` | Unit, API, integration & failure-path tests covering overlapping leases, duplicate apps, rent math, deposits, and maintenance. |
| 13 | Property API Documentation | `docs/api/openapi.yaml`, `docs/api/PropertySphere.postman_collection.json`, `src/app/api-docs/page.tsx` | OpenAPI 3.0 YAML/JSON spec, Postman collection, and interactive in-app `/api-docs` explorer. |
| 14 | Property Deployment | `netlify.toml`, `database/backup_restore.ps1`, `docs/incident-simulation.md` | Production HTTPS deployment on Netlify, environment separation via `.env.example`, backup/restore scripts, observability probes. |
| 15 | Property Incident Simulation | `src/app/admin/page.tsx`, `docs/incident-simulation.md` | Interactive Incident Lab verifying all 5 failure modes (`409`, `400`, `403`, idempotent `200`). |
