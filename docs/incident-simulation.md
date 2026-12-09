# Assessment 15: Property Incident Simulation & Root Cause Analysis

## Scenario Matrix Covered
PropertySphere implements automated detection, prevention, and live UI verification (`/admin`) for five critical real-estate operational incidents:

### 1. Incorrect Availability & Overlapping Active Leases (Capstone Invariant)
- **Incident**: Two tenants hold overlapping `ACTIVE` leases on the same unit (`unit-101`), corrupting occupancy and rent billing.
- **Root Cause**: Checking availability solely in frontend state or allowing `POST /leases` without an atomic interval overlap check.
- **Fix & Guardrails**:
  1. Application layer runs `assertNoOverlappingActiveLease` on both lease creation and activation, returning HTTP `409 OVERLAPPING_ACTIVE_LEASE`.
  2. PostgreSQL schema (`database/migrations/001_init.sql`) enforces `EXCLUDE USING gist (unit_id WITH =, daterange(start_date, end_date, '[]') WITH &&) WHERE (status = 'ACTIVE')`.
- **Regression Verification**: Automated tests in `tests/domain.test.ts`, `services/api/tests/api.test.ts`, and `/admin` Simulation Lab.

### 2. Premature Tenancy Activation (Reservation vs Confirmed Lease)
- **Incident**: Treating an unapproved application or unsigned draft as an active tenancy.
- **Root Cause**: Missing state precondition checks on `POST /leases` and `POST /leases/:id/activate`.
- **Fix**: Server verifies `application.status === 'APPROVED'` AND `lease.esignStatus === 'SIGNED_SANDBOX'` before allowing `ACTIVE` transition (`400 CONTRACT_REQUIREMENTS_INCOMPLETE`).

### 3. Duplicate Rental Applications
- **Incident**: A prospective tenant submits multiple parallel active applications for the same unit.
- **Fix**: Partial unique index `uq_active_application_per_unit_applicant` in PostgreSQL + service guard returning `409 DUPLICATE_APPLICATION`.

### 4. Rent Payment Mismatch & Double-Billing on Retries
- **Incident**: Network retries or duplicate payment webhooks credit a rent schedule twice or exceed remaining balance.
- **Fix**: Mandatory `idempotencyKey` unique constraint + balance validation (`400 PAYMENT_EXCEEDS_BALANCE`) + HMAC SHA-256 webhook signature verification (`401 INVALID_WEBHOOK_SIGNATURE`).

### 5. Cross-Tenant Document Exposure
- **Incident**: Tenant A fetches Tenant B's lease PDF or Owner's private structural audit document.
- **Fix**: `canAccessDocument` enforces `ownerUserId`, `lease.tenantId`, `property.ownerId`, or `admin` role server-side (`403 DOCUMENT_ACCESS_DENIED`).
