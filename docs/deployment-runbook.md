# PropertySphere Deployment, Security & Operations Runbook (Assessment 14)

## 1. Environment Separation
- **Local Development**: `http://localhost:3000` (Next.js App Router) + `http://localhost:4000` (Express API) + `http://localhost:8000` (FastAPI Analytics) using `.env` derived from `.env.example`.
- **Docker Compose Staging**: Full 6-container network (`postgres:16-alpine`, `redis:7-alpine`, `analytics`, `api`, `worker`, `web`) with internal Docker DNS and non-exposed database internals.
- **Production (Netlify)**: HTTPS enforced automatically at edge CDN (`*.netlify.app`), `@netlify/plugin-nextjs` runtime v5 running SSR and `/api/v1/*` handlers, response security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).

## 2. Secrets & Credential Governance
- Zero secrets committed to Git; `.env` and `.netlify/` are explicitly gitignored.
- Production runtime variables (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATABASE_URL`) are injected via Netlify Dashboard / CLI environment settings (`netlify env:set --secret`), never inside `netlify.toml`.

## 3. Database Network Isolation & Backup Verification
- PostgreSQL runs inside a private VPC/subnet or internal Docker network (`postgres:5432`) with TLS in production.
- Automated backups run via `database/backup_restore.ps1` / `database/backup_restore.sh` (`pg_dump --format=custom`), tested regularly against staging restore verification.

## 4. Health Monitoring & Observability
- `/api/v1/health` — Liveness probe
- `/api/v1/ready` — Readiness check confirming data store availability
- `/api/v1/metrics` — Operational counters (properties, units, active leases, open maintenance, payments)
- Correlation header `X-Request-ID` emitted on every API response for end-to-end request tracing.
