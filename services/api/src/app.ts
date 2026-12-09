import crypto from "crypto";
import bcrypt from "bcryptjs";
import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { checkPostgresHealth } from "./db.js";
import { enqueueRetrySafeNotification } from "./queue.js";

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "propertysphere_dev_access_secret_key_32_chars";
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "propertysphere_dev_refresh_secret_key_32_chars";
const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET || "replace_with_sandbox_webhook_secret";

export type Role = "property_owner" | "broker" | "prospective_tenant" | "active_tenant" | "facility_manager" | "admin";

export interface ApiState {
  users: Array<{ id: string; email: string; passwordHash: string; fullName: string; role: Role }>;
  revokedJtis: Set<string>;
  properties: Array<{ id: string; ownerId: string; name: string; city: string; latitude: number; longitude: number; estimatedMarketValue: number }>;
  units: Array<{ id: string; propertyId: string; unitNumber: string; bedrooms: number; monthlyRent: number; securityDeposit: number; status: "VACANT" | "RESERVED" | "OCCUPIED" | "MAINTENANCE" }>;
  listings: Array<{ id: string; unitId: string; title: string; askingRent: number; status: "ACTIVE" | "LEASED" }>;
  inquiries: Array<{ id: string; listingId: string; tenantId: string; message: string; status: string }>;
  visits: Array<{ id: string; listingId: string; tenantId: string; scheduledAt: string; status: string }>;
  applications: Array<{ id: string; listingId: string; unitId: string; applicantId: string; status: "SUBMITTED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" }>;
  leases: Array<{ id: string; unitId: string; applicationId: string; tenantId: string; ownerId: string; startDate: string; endDate: string; monthlyRent: number; esignStatus: "PENDING" | "SIGNED_SANDBOX"; status: "PENDING_SIGNATURE" | "ACTIVE" | "TERMINATED" }>;
  rentSchedules: Array<{ id: string; leaseId: string; periodMonth: string; amountDue: number; amountPaid: number; status: "PENDING" | "PARTIAL" | "PAID" | "OVERDUE" }>;
  deposits: Array<{ id: string; leaseId: string; tenantId: string; amountHeld: number; status: string }>;
  payments: Array<{ id: string; rentScheduleId: string; leaseId: string; payerId: string; amount: number; idempotencyKey: string; status: string }>;
  maintenance: Array<{ id: string; unitId: string; reporterId: string; title: string; priority: string; status: string; actualCost: number }>;
  documents: Array<{ id: string; ownerUserId: string; unitId: string; leaseId?: string; visibility: "OWNER_ONLY" | "LEASE_PARTIES" | "ADMIN_ONLY"; title: string }>;
}

export function createSeedState(): ApiState {
  const hash = bcrypt.hashSync("Demo@1234", 8);
  return {
    users: [
      { id: "usr-owner-1", email: "owner@propertysphere.dev", passwordHash: hash, fullName: "Aarav Mehta", role: "property_owner" },
      { id: "usr-broker-1", email: "broker@propertysphere.dev", passwordHash: hash, fullName: "Priya Sharma", role: "broker" },
      { id: "usr-prospect-1", email: "prospect@propertysphere.dev", passwordHash: hash, fullName: "Rohan Verma", role: "prospective_tenant" },
      { id: "usr-tenant-1", email: "tenant@propertysphere.dev", passwordHash: hash, fullName: "Ananya Nair", role: "active_tenant" },
      { id: "usr-facility-1", email: "facility@propertysphere.dev", passwordHash: hash, fullName: "Vikram Rao", role: "facility_manager" },
      { id: "usr-admin-1", email: "admin@propertysphere.dev", passwordHash: hash, fullName: "Kavita Iyer", role: "admin" },
    ],
    revokedJtis: new Set(),
    properties: [
      { id: "prop-1", ownerId: "usr-owner-1", name: "Emerald Heights Residences", city: "Bengaluru", latitude: 12.9716, longitude: 77.6412, estimatedMarketValue: 18500000 },
    ],
    units: [
      { id: "unit-101", propertyId: "prop-1", unitNumber: "A-101", bedrooms: 2, monthlyRent: 46000, securityDeposit: 138000, status: "OCCUPIED" },
      { id: "unit-102", propertyId: "prop-1", unitNumber: "A-204", bedrooms: 3, monthlyRent: 62000, securityDeposit: 186000, status: "VACANT" },
    ],
    listings: [
      { id: "lst-1", unitId: "unit-102", title: "Sunlit 3BHK Corner Residence", askingRent: 62000, status: "ACTIVE" },
      { id: "lst-4", unitId: "unit-101", title: "Emerald Heights 2BHK Suite", askingRent: 46000, status: "LEASED" },
    ],
    inquiries: [],
    visits: [],
    applications: [
      { id: "app-1", listingId: "lst-4", unitId: "unit-101", applicantId: "usr-tenant-1", status: "APPROVED" },
    ],
    leases: [
      {
        id: "lease-1",
        unitId: "unit-101",
        applicationId: "app-1",
        tenantId: "usr-tenant-1",
        ownerId: "usr-owner-1",
        startDate: "2026-10-01",
        endDate: "2027-09-30",
        monthlyRent: 46000,
        esignStatus: "SIGNED_SANDBOX",
        status: "ACTIVE",
      },
    ],
    rentSchedules: [
      { id: "rent-3", leaseId: "lease-1", periodMonth: "2026-12", amountDue: 46000, amountPaid: 0, status: "OVERDUE" },
    ],
    deposits: [{ id: "dep-1", leaseId: "lease-1", tenantId: "usr-tenant-1", amountHeld: 138000, status: "HELD" }],
    payments: [],
    maintenance: [{ id: "mnt-1", unitId: "unit-101", reporterId: "usr-tenant-1", title: "AC Thermostat", priority: "HIGH", status: "OPEN", actualCost: 0 }],
    documents: [
      { id: "doc-1", ownerUserId: "usr-tenant-1", unitId: "unit-101", leaseId: "lease-1", visibility: "LEASE_PARTIES", title: "Lease A-101 PDF" },
      { id: "doc-2", ownerUserId: "usr-owner-1", unitId: "unit-101", visibility: "OWNER_ONLY", title: "Private Owner Title Audit" },
    ],
  };
}

interface AuthedReq extends Request {
  actor?: { id: string; email: string; role: Role; jti: string };
  requestId?: string;
}

export function createExpressApp(state: ApiState = createSeedState()) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  const metrics = { requestsTotal: 0, errorsTotal: 0 };

  app.use((req: AuthedReq, res: Response, next: NextFunction) => {
    const reqId = (req.headers["x-request-id"] as string) || crypto.randomUUID();
    req.requestId = reqId;
    res.setHeader("X-Request-ID", reqId);
    metrics.requestsTotal += 1;
    next();
  });

  function requireAuth(req: AuthedReq, res: Response, next: NextFunction) {
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) {
      res.status(401).json({ error: "UNAUTHORIZED", message: "Missing bearer token", requestId: req.requestId });
      return;
    }
    try {
      const payload = jwt.verify(auth.slice(7), ACCESS_SECRET) as { sub: string; email: string; role: Role; jti: string; type: string };
      if (payload.type !== "access" || state.revokedJtis.has(payload.jti)) {
        res.status(401).json({ error: "TOKEN_REVOKED", message: "Invalid or revoked token" });
        return;
      }
      req.actor = { id: payload.sub, email: payload.email, role: payload.role, jti: payload.jti };
      next();
    } catch {
      res.status(401).json({ error: "INVALID_TOKEN", message: "Token expired or invalid" });
    }
  }

  function allowRoles(...roles: Role[]) {
    return (req: AuthedReq, res: Response, next: NextFunction) => {
      if (!req.actor || !roles.includes(req.actor.role)) {
        res.status(403).json({ error: "FORBIDDEN_ROLE", message: "Insufficient role permissions" });
        return;
      }
      next();
    };
  }

  // Health & Observability
  app.get("/health", (_req, res) => res.json({ status: "ok", service: "propertysphere-express" }));
  app.get("/api/v1/health", (_req, res) => res.json({ status: "ok", service: "propertysphere-express" }));
  app.get("/ready", async (_req, res) => {
    const pgUp = await checkPostgresHealth();
    res.json({ ready: true, postgresConfigured: Boolean(process.env.DATABASE_URL), postgresReachable: pgUp });
  });
  app.get("/metrics", (_req, res) => res.json({ ...metrics, activeLeases: state.leases.filter((l) => l.status === "ACTIVE").length }));

  // Auth
  app.post("/api/v1/auth/login", (req, res) => {
    const parsed = z.object({ email: z.string().email(), password: z.string().min(6) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Valid email and password required" });
      return;
    }
    const user = state.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
    if (!user || !bcrypt.compareSync(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: "INVALID_CREDENTIALS", message: "Invalid email or password" });
      return;
    }
    const accessToken = jwt.sign({ sub: user.id, email: user.email, role: user.role, type: "access", jti: crypto.randomUUID() }, ACCESS_SECRET, { expiresIn: "15m" });
    const refreshToken = jwt.sign({ sub: user.id, email: user.email, role: user.role, type: "refresh", jti: crypto.randomUUID() }, REFRESH_SECRET, { expiresIn: "7d" });
    res.json({ accessToken, refreshToken, user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role } });
  });

  app.post("/api/v1/auth/logout", requireAuth, (req: AuthedReq, res) => {
    if (req.actor) state.revokedJtis.add(req.actor.jti);
    res.json({ ok: true, revoked: true });
  });

  // Listings & Search
  app.get("/api/v1/listings", (req, res) => {
    const maxRent = req.query.maxRent ? Number(req.query.maxRent) : undefined;
    const items = state.listings.filter((l) => l.status === "ACTIVE" && (maxRent === undefined || l.askingRent <= maxRent));
    res.json({ items, total: items.length });
  });

  // Applications
  app.post("/api/v1/applications", requireAuth, allowRoles("prospective_tenant", "active_tenant", "admin"), (req: AuthedReq, res) => {
    const parsed = z.object({ listingId: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "listingId is required" });
      return;
    }
    const listing = state.listings.find((l) => l.id === parsed.data.listingId && l.status === "ACTIVE");
    if (!listing) {
      res.status(400).json({ error: "LISTING_UNAVAILABLE", message: "Active listing required" });
      return;
    }
    const dup = state.applications.find((a) => a.unitId === listing.unitId && a.applicantId === req.actor!.id && ["SUBMITTED", "UNDER_REVIEW", "APPROVED"].includes(a.status));
    if (dup) {
      res.status(409).json({ error: "DUPLICATE_APPLICATION", message: "Duplicate active application for unit" });
      return;
    }
    const created = { id: `app-${crypto.randomUUID().slice(0, 8)}`, listingId: listing.id, unitId: listing.unitId, applicantId: req.actor!.id, status: "SUBMITTED" as const };
    state.applications.push(created);
    res.status(201).json({ item: created });
  });

  app.patch("/api/v1/applications/:id/review", requireAuth, allowRoles("broker", "property_owner", "admin"), (req, res) => {
    const appRec = state.applications.find((a) => a.id === req.params.id);
    if (!appRec) {
      res.status(404).json({ error: "NOT_FOUND", message: "Application not found" });
      return;
    }
    const parsed = z.object({ status: z.enum(["UNDER_REVIEW", "APPROVED", "REJECTED"]) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid application status" });
      return;
    }
    appRec.status = parsed.data.status;
    res.json({ item: appRec });
  });

  // Leases & Overlap / Contract Guards
  app.post("/api/v1/leases", requireAuth, allowRoles("property_owner", "broker", "admin"), (req, res) => {
    const parsed = z.object({ applicationId: z.string().min(1), startDate: z.string().min(8), endDate: z.string().min(8) }).safeParse(req.body);
    if (!parsed.success || parsed.data.endDate <= parsed.data.startDate) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Valid applicationId, startDate, and endDate required" });
      return;
    }
    const appRec = state.applications.find((a) => a.id === parsed.data.applicationId);
    if (!appRec) {
      res.status(404).json({ error: "APPLICATION_NOT_FOUND", message: "Application not found" });
      return;
    }
    if (appRec.status !== "APPROVED") {
      res.status(400).json({ error: "APPLICATION_NOT_APPROVED", message: "Application must be APPROVED before lease creation" });
      return;
    }
    const overlap = state.leases.find((l) => l.unitId === appRec.unitId && l.status === "ACTIVE" && l.startDate <= parsed.data.endDate && l.endDate >= parsed.data.startDate);
    if (overlap) {
      res.status(409).json({ error: "OVERLAPPING_ACTIVE_LEASE", message: `Overlaps active lease ${overlap.id}` });
      return;
    }
    const unit = state.units.find((u) => u.id === appRec.unitId)!;
    const prop = state.properties.find((p) => p.id === unit.propertyId)!;
    const lease = {
      id: `lease-${crypto.randomUUID().slice(0, 8)}`,
      unitId: unit.id,
      applicationId: appRec.id,
      tenantId: appRec.applicantId,
      ownerId: prop.ownerId,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      monthlyRent: unit.monthlyRent,
      esignStatus: "PENDING" as const,
      status: "PENDING_SIGNATURE" as const,
    };
    state.leases.push(lease);
    res.status(201).json({ item: lease });
  });

  app.post("/api/v1/leases/:id/sign", requireAuth, (req: AuthedReq, res) => {
    const lease = state.leases.find((l) => l.id === req.params.id);
    if (!lease) {
      res.status(404).json({ error: "LEASE_NOT_FOUND", message: "Lease not found" });
      return;
    }
    if (req.actor!.role !== "admin" && req.actor!.id !== lease.tenantId && req.actor!.id !== lease.ownerId) {
      res.status(403).json({ error: "FORBIDDEN_SIGNER", message: "Not a party to this lease" });
      return;
    }
    lease.esignStatus = "SIGNED_SANDBOX";
    res.json({ item: lease });
  });

  app.post("/api/v1/leases/:id/activate", requireAuth, allowRoles("property_owner", "admin"), async (req, res) => {
    const lease = state.leases.find((l) => l.id === req.params.id);
    if (!lease) {
      res.status(404).json({ error: "LEASE_NOT_FOUND", message: "Lease not found" });
      return;
    }
    const appRec = state.applications.find((a) => a.id === lease.applicationId);
    if (!appRec || appRec.status !== "APPROVED" || lease.esignStatus !== "SIGNED_SANDBOX") {
      res.status(400).json({ error: "CONTRACT_REQUIREMENTS_INCOMPLETE", message: "Approval and sandbox e-signature required" });
      return;
    }
    const overlap = state.leases.find((l) => l.id !== lease.id && l.unitId === lease.unitId && l.status === "ACTIVE" && l.startDate <= lease.endDate && l.endDate >= lease.startDate);
    if (overlap) {
      res.status(409).json({ error: "OVERLAPPING_ACTIVE_LEASE", message: "Unit already has overlapping active lease" });
      return;
    }
    lease.status = "ACTIVE";
    await enqueueRetrySafeNotification({ jobId: `lease-${lease.id}`, recipientId: lease.tenantId, eventType: "LEASE_ACTIVATED", payload: { leaseId: lease.id } });
    res.json({ item: lease });
  });

  // Idempotent Payments & Signed Webhook Verification
  app.post("/api/v1/payments", requireAuth, (req: AuthedReq, res) => {
    const parsed = z.object({ rentScheduleId: z.string().min(1), amount: z.number().positive(), idempotencyKey: z.string().min(6) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid payment payload" });
      return;
    }
    const replay = state.payments.find((p) => p.idempotencyKey === parsed.data.idempotencyKey);
    if (replay) {
      const sched = state.rentSchedules.find((r) => r.id === replay.rentScheduleId);
      res.status(200).json({ payment: replay, schedule: sched, idempotentReplay: true });
      return;
    }
    const sched = state.rentSchedules.find((r) => r.id === parsed.data.rentScheduleId);
    if (!sched) {
      res.status(404).json({ error: "RENT_SCHEDULE_NOT_FOUND", message: "Rent schedule missing" });
      return;
    }
    const remaining = Math.max(sched.amountDue - sched.amountPaid, 0);
    if (parsed.data.amount > remaining + 0.001) {
      res.status(400).json({ error: "PAYMENT_EXCEEDS_BALANCE", message: "Amount exceeds remaining rent due" });
      return;
    }
    sched.amountPaid += parsed.data.amount;
    sched.status = sched.amountPaid >= sched.amountDue ? "PAID" : "PARTIAL";
    const payment = {
      id: `pay-${crypto.randomUUID().slice(0, 8)}`,
      rentScheduleId: sched.id,
      leaseId: sched.leaseId,
      payerId: req.actor!.id,
      amount: parsed.data.amount,
      idempotencyKey: parsed.data.idempotencyKey,
      status: "SUCCEEDED",
    };
    state.payments.push(payment);
    res.status(201).json({ payment, schedule: sched, idempotentReplay: false });
  });

  app.post("/api/v1/webhooks/payment-sandbox", (req, res) => {
    const sig = req.headers["x-webhook-signature"] as string;
    const expected = crypto.createHmac("sha256", WEBHOOK_SECRET).update(JSON.stringify(req.body || {})).digest("hex");
    if (!sig || sig !== expected) {
      res.status(401).json({ error: "INVALID_WEBHOOK_SIGNATURE", message: "Webhook signature mismatch" });
      return;
    }
    res.json({ verified: true });
  });

  // Documents RBAC & Ownership
  app.get("/api/v1/documents/:id", requireAuth, (req: AuthedReq, res) => {
    const doc = state.documents.find((d) => d.id === req.params.id);
    if (!doc) {
      res.status(404).json({ error: "DOCUMENT_NOT_FOUND", message: "Document not found" });
      return;
    }
    const actor = req.actor!;
    if (actor.role !== "admin" && doc.ownerUserId !== actor.id) {
      if (doc.visibility === "OWNER_ONLY" || doc.visibility === "ADMIN_ONLY") {
        res.status(403).json({ error: "DOCUMENT_ACCESS_DENIED", message: "Forbidden document access" });
        return;
      }
      const lease = doc.leaseId ? state.leases.find((l) => l.id === doc.leaseId) : undefined;
      if (!lease || (lease.tenantId !== actor.id && lease.ownerId !== actor.id)) {
        res.status(403).json({ error: "DOCUMENT_ACCESS_DENIED", message: "Not party to lease document" });
        return;
      }
    }
    res.json({ item: doc });
  });

  // Maintenance
  app.patch("/api/v1/maintenance/:id", requireAuth, allowRoles("facility_manager", "property_owner", "admin"), (req, res) => {
    const ticket = state.maintenance.find((m) => m.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: "MAINTENANCE_NOT_FOUND", message: "Ticket not found" });
      return;
    }
    const parsed = z.object({ status: z.enum(["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(), actualCost: z.number().nonnegative().optional() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid update payload" });
      return;
    }
    if (parsed.data.status) ticket.status = parsed.data.status;
    if (parsed.data.actualCost !== undefined) ticket.actualCost = parsed.data.actualCost;
    res.json({ item: ticket });
  });

  app.use((err: Error, req: AuthedReq, res: Response, _next: NextFunction) => {
    metrics.errorsTotal += 1;
    res.status(500).json({ error: "INTERNAL_ERROR", message: "Server error", requestId: req.requestId });
  });

  return app;
}
