# PropertySphere System Architecture, ER & Data-Flow Diagrams

## 1. High-Level Service Architecture

```mermaid
flowchart LR
  User["Web Browser / 6 User Personas"] -->|HTTPS| Next["Next.js App Router UI (Port 3000)"]
  Next -->|/api/v1/* Gateway| Express["Express.js Core REST API (Port 4000)"]
  Next -->|Standalone / Netlify Serverless Fallback| Domain["Unified TypeScript Domain Engine"]
  Express -->|SQL / Transactions| PG[("PostgreSQL 16 + btree_gist")]
  Express -->|Cache & Retry Jobs| Redis[("Redis 7 + BullMQ Worker")]
  Express -->|Analytics & Geo Calls| FastAPI["Python 3 FastAPI Analytics & Geo (Port 8000)"]
  Express -.->|Sandbox Hooks| Sandboxes["Maps / Object Storage / E-Sign / Payment / Notify Sandboxes"]
```

## 2. Database Entity-Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ PROPERTIES : owns
  PROPERTIES ||--o{ UNITS : contains
  UNITS ||--o{ LISTINGS : advertised_in
  LISTINGS ||--o{ INQUIRIES : receives
  LISTINGS ||--o{ SITE_VISITS : schedules
  LISTINGS ||--o{ APPLICATIONS : receives
  APPLICATIONS ||--o| LEASES : converts_to
  UNITS ||--o{ LEASES : leased_via
  LEASES ||--o{ RENT_SCHEDULES : generates
  LEASES ||--|| DEPOSITS : holds
  RENT_SCHEDULES ||--o{ PAYMENTS : settled_by
  UNITS ||--o{ MAINTENANCE_REQUESTS : requires
  LEASES ||--o{ DOCUMENTS : attaches
```

## 3. Rental Lifecycle & Capstone Safety Data Flow

```mermaid
sequenceDiagram
  participant Tenant as Prospective Tenant
  participant Broker as Broker CRM
  participant Owner as Property Owner
  participant API as Lease Engine & PostgreSQL

  Tenant->>API: POST /applications (duplicate check)
  API-->>Tenant: 201 SUBMITTED (or 409 DUPLICATE_APPLICATION)
  Broker->>API: PATCH /applications/:id/review (APPROVED)
  Owner->>API: POST /leases (checks overlapping ACTIVE leases)
  API-->>Owner: 201 PENDING_SIGNATURE (or 409 OVERLAPPING_ACTIVE_LEASE)
  Tenant->>API: POST /leases/:id/sign (E-Sign Sandbox)
  Owner->>API: POST /leases/:id/activate (verifies APPROVED + SIGNED_SANDBOX + zero overlap)
  API-->>Owner: 200 ACTIVE + generates Rent Schedules & Escrow Deposit
```
