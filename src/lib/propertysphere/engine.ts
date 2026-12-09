import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { getStore, persistStore } from "./store";
import type {
  AuditLog,
  DocumentRecord,
  Lease,
  MaintenanceRequest,
  Payment,
  PropertySphereDatabase,
  RentSchedule,
  SafeUser,
  User,
  UserRole,
} from "./types";

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "propertysphere_dev_access_secret_key_32_chars";
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "propertysphere_dev_refresh_secret_key_32_chars";

export class DomainError extends Error {
  statusCode: number;
  code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: "access" | "refresh";
  jti: string;
}

export function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    phone: user.phone,
  };
}

export function issueTokenPair(user: User) {
  const accessJti = crypto.randomUUID();
  const refreshJti = crypto.randomUUID();
  const accessToken = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: "access", jti: accessJti } satisfies TokenPayload,
    ACCESS_SECRET,
    { expiresIn: "15m" }
  );
  const refreshToken = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: "refresh", jti: refreshJti } satisfies TokenPayload,
    REFRESH_SECRET,
    { expiresIn: "7d" }
  );
  return { accessToken, refreshToken, user: toSafeUser(user) };
}

export function verifyAccessToken(token: string): SafeUser {
  try {
    const decoded = jwt.verify(token, ACCESS_SECRET) as TokenPayload;
    if (decoded.type !== "access") {
      throw new DomainError(401, "INVALID_TOKEN_TYPE", "Access token required");
    }
    const db = getStore();
    if (db.revokedTokens.includes(decoded.jti)) {
      throw new DomainError(401, "TOKEN_REVOKED", "Session token has been revoked");
    }
    const user = db.users.find((u) => u.id === decoded.sub && u.isActive);
    if (!user) {
      throw new DomainError(401, "USER_NOT_FOUND", "Authenticated account no longer exists");
    }
    return toSafeUser(user);
  } catch (err) {
    if (err instanceof DomainError) throw err;
    throw new DomainError(401, "INVALID_TOKEN", "Invalid or expired access token");
  }
}

export function loginWithPassword(email: string, password: string) {
  const db = getStore();
  const user = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    throw new DomainError(401, "INVALID_CREDENTIALS", "Incorrect email or password");
  }
  return issueTokenPair(user);
}

export function registerAccount(input: {
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
  phone: string;
}) {
  const db = getStore();
  if (db.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) {
    throw new DomainError(409, "EMAIL_EXISTS", "An account with this email already exists");
  }
  const user: User = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    email: input.email.toLowerCase(),
    passwordHash: bcrypt.hashSync(input.password, 8),
    fullName: input.fullName,
    role: input.role,
    phone: input.phone,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  recordAudit(db, user.id, "user", user.id, "USER_REGISTERED", { role: user.role });
  persistStore(db);
  return issueTokenPair(user);
}

export function refreshSession(refreshToken: string) {
  try {
    const decoded = jwt.verify(refreshToken, REFRESH_SECRET) as TokenPayload;
    if (decoded.type !== "refresh") {
      throw new DomainError(401, "INVALID_TOKEN_TYPE", "Refresh token required");
    }
    const db = getStore();
    if (db.revokedTokens.includes(decoded.jti)) {
      throw new DomainError(401, "TOKEN_REVOKED", "Refresh token has been revoked");
    }
    const user = db.users.find((u) => u.id === decoded.sub && u.isActive);
    if (!user) {
      throw new DomainError(401, "USER_NOT_FOUND", "User not found");
    }
    // Rotate refresh token by revoking old jti
    db.revokedTokens.push(decoded.jti);
    persistStore(db);
    return issueTokenPair(user);
  } catch (err) {
    if (err instanceof DomainError) throw err;
    throw new DomainError(401, "INVALID_REFRESH_TOKEN", "Invalid or expired refresh token");
  }
}

export function revokeToken(token: string) {
  const db = getStore();
  try {
    const decoded = jwt.decode(token) as TokenPayload | null;
    if (decoded?.jti && !db.revokedTokens.includes(decoded.jti)) {
      db.revokedTokens.push(decoded.jti);
      persistStore(db);
    }
  } catch {
    // No-op if unparseable
  }
}

export function requireRole(actor: SafeUser, allowed: UserRole[]) {
  if (!allowed.includes(actor.role)) {
    throw new DomainError(
      403,
      "FORBIDDEN_ROLE",
      `Role '${actor.role}' is not permitted to perform this action`
    );
  }
}

export function recordAudit(
  db: PropertySphereDatabase,
  actorId: string,
  entityType: string,
  entityId: string,
  action: string,
  details: Record<string, unknown> = {},
  requestId = "req-internal"
): AuditLog {
  const log: AuditLog = {
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorId,
    entityType,
    entityId,
    action,
    details,
    requestId,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(log);
  return log;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0;
  const toRad = (deg: number) => (deg * Math.PI) / 180.0;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1000) / 1000;
}

export function searchListings(params: {
  city?: string;
  q?: string;
  maxRent?: number;
  minBedrooms?: number;
  originLat?: number;
  originLng?: number;
  radiusKm?: number;
  onlyActive?: boolean;
}) {
  const db = getStore();
  return db.listings
    .map((listing) => {
      const unit = db.units.find((u) => u.id === listing.unitId);
      const property = unit ? db.properties.find((p) => p.id === unit.propertyId) : undefined;
      if (!unit || !property) return null;
      const distanceKm =
        params.originLat !== undefined && params.originLng !== undefined
          ? haversineKm(params.originLat, params.originLng, property.latitude, property.longitude)
          : null;
      return { listing, unit, property, distanceKm };
    })
    .filter((item): item is NonNullable<typeof item> => {
      if (!item) return false;
      if (params.onlyActive !== false && item.listing.status !== "ACTIVE") return false;
      if (params.city && item.property.city.toLowerCase() !== params.city.toLowerCase()) return false;
      if (params.maxRent !== undefined && item.listing.askingRent > params.maxRent) return false;
      if (params.minBedrooms !== undefined && item.unit.bedrooms < params.minBedrooms) return false;
      if (params.radiusKm !== undefined && item.distanceKm !== null && item.distanceKm > params.radiusKm) {
        return false;
      }
      if (params.q) {
        const needle = params.q.toLowerCase();
        const hay = `${item.listing.title} ${item.listing.description} ${item.property.name} ${item.property.city} ${item.property.addressLine}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
      return a.listing.askingRent - b.listing.askingRent;
    });
}

export function createProperty(
  actor: SafeUser,
  input: {
    name: string;
    propertyType: "apartment" | "villa" | "commercial" | "studio" | "townhouse";
    addressLine: string;
    city: string;
    state: string;
    postalCode: string;
    latitude: number;
    longitude: number;
    estimatedMarketValue: number;
    amenities: string[];
  },
  requestId: string
) {
  requireRole(actor, ["property_owner", "admin"]);
  const db = getStore();
  const prop = {
    id: `prop-${crypto.randomUUID().slice(0, 8)}`,
    ownerId: actor.id,
    brokerId: "usr-broker-1",
    facilityManagerId: "usr-facility-1",
    ...input,
    createdAt: new Date().toISOString(),
  };
  db.properties.push(prop);
  recordAudit(db, actor.id, "property", prop.id, "PROPERTY_CREATED", { name: prop.name }, requestId);
  persistStore(db);
  return prop;
}

export function createUnit(
  actor: SafeUser,
  input: {
    propertyId: string;
    unitNumber: string;
    floorNumber: number;
    bedrooms: number;
    bathrooms: number;
    areaSqft: number;
    monthlyRent: number;
    securityDepositAmount: number;
  },
  requestId: string
) {
  requireRole(actor, ["property_owner", "admin"]);
  const db = getStore();
  const property = db.properties.find((p) => p.id === input.propertyId);
  if (!property) throw new DomainError(404, "PROPERTY_NOT_FOUND", "Property does not exist");
  if (actor.role !== "admin" && property.ownerId !== actor.id) {
    throw new DomainError(403, "NOT_PROPERTY_OWNER", "You do not own this property");
  }
  if (db.units.some((u) => u.propertyId === input.propertyId && u.unitNumber === input.unitNumber)) {
    throw new DomainError(409, "DUPLICATE_UNIT", "Unit number already exists in this property");
  }
  const unit = {
    id: `unit-${crypto.randomUUID().slice(0, 8)}`,
    ...input,
    status: "VACANT" as const,
  };
  db.units.push(unit);
  recordAudit(db, actor.id, "unit", unit.id, "UNIT_CREATED", { unitNumber: unit.unitNumber }, requestId);
  persistStore(db);
  return unit;
}

export function createListing(
  actor: SafeUser,
  input: {
    unitId: string;
    title: string;
    description: string;
    askingRent: number;
    availableFrom: string;
    furnishedStatus: "UNFURNISHED" | "SEMI_FURNISHED" | "FULLY_FURNISHED";
  },
  requestId: string
) {
  requireRole(actor, ["property_owner", "broker", "admin"]);
  const db = getStore();
  const unit = db.units.find((u) => u.id === input.unitId);
  if (!unit) throw new DomainError(404, "UNIT_NOT_FOUND", "Unit not found");
  const property = db.properties.find((p) => p.id === unit.propertyId);
  if (!property) throw new DomainError(404, "PROPERTY_NOT_FOUND", "Parent property not found");
  if (actor.role === "property_owner" && property.ownerId !== actor.id) {
    throw new DomainError(403, "NOT_PROPERTY_OWNER", "Cannot list a unit you do not own");
  }
  const listing = {
    id: `lst-${crypto.randomUUID().slice(0, 8)}`,
    unitId: input.unitId,
    brokerId: actor.role === "broker" ? actor.id : property.brokerId,
    title: input.title,
    description: input.description,
    askingRent: input.askingRent,
    availableFrom: input.availableFrom,
    status: "ACTIVE" as const,
    furnishedStatus: input.furnishedStatus,
    createdAt: new Date().toISOString(),
  };
  db.listings.push(listing);
  recordAudit(db, actor.id, "listing", listing.id, "LISTING_PUBLISHED", { unitId: unit.id }, requestId);
  persistStore(db);
  return listing;
}

export function createApplication(
  actor: SafeUser,
  input: {
    listingId: string;
    monthlyIncome: number;
    employmentStatus: string;
    desiredStartDate: string;
    desiredMonths: number;
  },
  requestId: string
) {
  requireRole(actor, ["prospective_tenant", "active_tenant", "admin"]);
  const db = getStore();
  const listing = db.listings.find((l) => l.id === input.listingId);
  if (!listing || listing.status !== "ACTIVE") {
    throw new DomainError(400, "LISTING_UNAVAILABLE", "Listing is not active for applications");
  }
  const duplicate = db.applications.find(
    (a) =>
      a.unitId === listing.unitId &&
      a.applicantId === actor.id &&
      ["SUBMITTED", "UNDER_REVIEW", "APPROVED"].includes(a.status)
  );
  if (duplicate) {
    throw new DomainError(
      409,
      "DUPLICATE_APPLICATION",
      "You already have an active application for this unit"
    );
  }
  const application = {
    id: `app-${crypto.randomUUID().slice(0, 8)}`,
    listingId: listing.id,
    unitId: listing.unitId,
    applicantId: actor.id,
    monthlyIncome: input.monthlyIncome,
    employmentStatus: input.employmentStatus,
    desiredStartDate: input.desiredStartDate,
    desiredMonths: input.desiredMonths,
    status: "SUBMITTED" as const,
    createdAt: new Date().toISOString(),
  };
  db.applications.push(application);
  recordAudit(db, actor.id, "application", application.id, "APPLICATION_SUBMITTED", { unitId: listing.unitId }, requestId);
  persistStore(db);
  return application;
}

export function reviewApplication(
  actor: SafeUser,
  applicationId: string,
  input: { status: "UNDER_REVIEW" | "APPROVED" | "REJECTED"; reviewNotes: string },
  requestId: string
) {
  requireRole(actor, ["broker", "property_owner", "admin"]);
  const db = getStore();
  const appRecord = db.applications.find((a) => a.id === applicationId);
  if (!appRecord) throw new DomainError(404, "APPLICATION_NOT_FOUND", "Application not found");
  appRecord.status = input.status;
  appRecord.reviewerId = actor.id;
  appRecord.reviewNotes = input.reviewNotes;
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    recipientId: appRecord.applicantId,
    channel: "EMAIL_SANDBOX",
    subject: `Application ${input.status}`,
    body: `Your rental application ${appRecord.id} moved to ${input.status}.`,
    createdAt: new Date().toISOString(),
  });
  recordAudit(db, actor.id, "application", appRecord.id, `APPLICATION_${input.status}`, {}, requestId);
  persistStore(db);
  return appRecord;
}

export function assertNoOverlappingActiveLease(
  db: PropertySphereDatabase,
  unitId: string,
  startDate: string,
  endDate: string,
  ignoreLeaseId?: string
) {
  if (endDate <= startDate) {
    throw new DomainError(400, "INVALID_LEASE_DATES", "Lease endDate must be after startDate");
  }
  const conflict = db.leases.find(
    (l) =>
      l.id !== ignoreLeaseId &&
      l.unitId === unitId &&
      l.status === "ACTIVE" &&
      l.startDate <= endDate &&
      l.endDate >= startDate
  );
  if (conflict) {
    throw new DomainError(
      409,
      "OVERLAPPING_ACTIVE_LEASE",
      `Unit ${unitId} already has active lease ${conflict.id} (${conflict.startDate} to ${conflict.endDate})`
    );
  }
}

export function createLeaseDraft(
  actor: SafeUser,
  input: { applicationId: string; startDate: string; endDate: string },
  requestId: string
): Lease {
  requireRole(actor, ["property_owner", "broker", "admin"]);
  const db = getStore();
  const appRecord = db.applications.find((a) => a.id === input.applicationId);
  if (!appRecord) throw new DomainError(404, "APPLICATION_NOT_FOUND", "Application not found");
  if (appRecord.status !== "APPROVED") {
    throw new DomainError(
      400,
      "APPLICATION_NOT_APPROVED",
      "A reservation or unapproved application cannot become a tenancy before approval"
    );
  }
  const unit = db.units.find((u) => u.id === appRecord.unitId);
  if (!unit) throw new DomainError(404, "UNIT_NOT_FOUND", "Unit not found");
  const property = db.properties.find((p) => p.id === unit.propertyId);
  if (!property) throw new DomainError(404, "PROPERTY_NOT_FOUND", "Property not found");
  if (actor.role === "property_owner" && property.ownerId !== actor.id) {
    throw new DomainError(403, "NOT_PROPERTY_OWNER", "Not owner of target unit");
  }

  assertNoOverlappingActiveLease(db, unit.id, input.startDate, input.endDate);

  const existing = db.leases.find((l) => l.applicationId === appRecord.id);
  if (existing) {
    throw new DomainError(409, "LEASE_ALREADY_EXISTS", "A lease already exists for this application");
  }

  const lease: Lease = {
    id: `lease-${crypto.randomUUID().slice(0, 8)}`,
    unitId: unit.id,
    applicationId: appRecord.id,
    tenantId: appRecord.applicantId,
    ownerId: property.ownerId,
    startDate: input.startDate,
    endDate: input.endDate,
    monthlyRent: unit.monthlyRent,
    securityDeposit: unit.securityDepositAmount,
    esignStatus: "PENDING",
    esignEnvelopeId: `env-sandbox-${crypto.randomUUID().slice(0, 8)}`,
    status: "PENDING_SIGNATURE",
    createdAt: new Date().toISOString(),
  };
  db.leases.push(lease);
  unit.status = "RESERVED";
  recordAudit(db, actor.id, "lease", lease.id, "LEASE_DRAFT_CREATED", { unitId: unit.id }, requestId);
  persistStore(db);
  return lease;
}

export function signLeaseSandbox(actor: SafeUser, leaseId: string, requestId: string): Lease {
  const db = getStore();
  const lease = db.leases.find((l) => l.id === leaseId);
  if (!lease) throw new DomainError(404, "LEASE_NOT_FOUND", "Lease not found");
  if (actor.role !== "admin" && actor.id !== lease.tenantId && actor.id !== lease.ownerId) {
    throw new DomainError(403, "FORBIDDEN_SIGNER", "Only lease parties can sign in e-signature sandbox");
  }
  lease.esignStatus = "SIGNED_SANDBOX";
  recordAudit(db, actor.id, "lease", lease.id, "ESIGN_SANDBOX_SIGNED", { envelope: lease.esignEnvelopeId }, requestId);
  persistStore(db);
  return lease;
}

export function activateLease(actor: SafeUser, leaseId: string, requestId: string) {
  requireRole(actor, ["property_owner", "admin"]);
  const db = getStore();
  const lease = db.leases.find((l) => l.id === leaseId);
  if (!lease) throw new DomainError(404, "LEASE_NOT_FOUND", "Lease not found");
  if (actor.role === "property_owner" && lease.ownerId !== actor.id) {
    throw new DomainError(403, "NOT_PROPERTY_OWNER", "You do not own this property");
  }
  const appRecord = db.applications.find((a) => a.id === lease.applicationId);
  if (!appRecord || appRecord.status !== "APPROVED") {
    throw new DomainError(
      400,
      "CONTRACT_REQUIREMENTS_INCOMPLETE",
      "Cannot confirm tenancy until application is APPROVED"
    );
  }
  if (lease.esignStatus !== "SIGNED_SANDBOX") {
    throw new DomainError(
      400,
      "CONTRACT_REQUIREMENTS_INCOMPLETE",
      "Cannot activate lease before sandbox e-signature is signed"
    );
  }

  assertNoOverlappingActiveLease(db, lease.unitId, lease.startDate, lease.endDate, lease.id);

  lease.status = "ACTIVE";
  lease.activatedAt = new Date().toISOString();

  const unit = db.units.find((u) => u.id === lease.unitId);
  if (unit) unit.status = "OCCUPIED";

  const listing = db.listings.find((l) => l.unitId === lease.unitId && l.status === "ACTIVE");
  if (listing) listing.status = "LEASED";

  // Promote prospective tenant user role to active_tenant when lease activates
  const tenantUser = db.users.find((u) => u.id === lease.tenantId);
  if (tenantUser && tenantUser.role === "prospective_tenant") {
    tenantUser.role = "active_tenant";
  }

  // Generate first 3 monthly rent schedules if not present
  const start = new Date(`${lease.startDate}T00:00:00Z`);
  for (let i = 0; i < 3; i++) {
    const dt = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 5));
    const periodMonth = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    if (!db.rentSchedules.some((r) => r.leaseId === lease.id && r.periodMonth === periodMonth)) {
      db.rentSchedules.push({
        id: `rent-${crypto.randomUUID().slice(0, 8)}`,
        leaseId: lease.id,
        periodMonth,
        dueDate: dt.toISOString().slice(0, 10),
        amountDue: lease.monthlyRent,
        amountPaid: 0,
        status: "PENDING",
      });
    }
  }

  // Create deposit record & lease agreement document
  if (!db.deposits.some((d) => d.leaseId === lease.id)) {
    db.deposits.push({
      id: `dep-${crypto.randomUUID().slice(0, 8)}`,
      leaseId: lease.id,
      tenantId: lease.tenantId,
      amountHeld: lease.securityDeposit,
      deductions: 0,
      refundedAmount: 0,
      status: "HELD",
      notes: "Escrow sandbox security deposit recorded at activation.",
      updatedAt: new Date().toISOString(),
    });
  }

  db.documents.push({
    id: `doc-${crypto.randomUUID().slice(0, 8)}`,
    ownerUserId: lease.tenantId,
    unitId: lease.unitId,
    leaseId: lease.id,
    docType: "LEASE_AGREEMENT",
    title: `Executed Lease Contract — ${lease.id}`,
    storageKey: `leases/${lease.id}/signed_contract_sandbox.pdf`,
    mimeType: "application/pdf",
    visibility: "LEASE_PARTIES",
    createdAt: new Date().toISOString(),
  });

  recordAudit(db, actor.id, "lease", lease.id, "LEASE_ACTIVATED", { unitId: lease.unitId }, requestId);
  persistStore(db);
  return lease;
}

export function payRentIdempotent(
  actor: SafeUser,
  input: { rentScheduleId: string; amount: number; idempotencyKey: string },
  requestId: string
): { payment: Payment; schedule: RentSchedule; idempotentReplay: boolean } {
  requireRole(actor, ["active_tenant", "prospective_tenant", "property_owner", "admin"]);
  const db = getStore();

  const existingPayment = db.payments.find((p) => p.idempotencyKey === input.idempotencyKey);
  if (existingPayment) {
    const existingSchedule = db.rentSchedules.find((r) => r.id === existingPayment.rentScheduleId);
    if (!existingSchedule) {
      throw new DomainError(404, "RENT_SCHEDULE_NOT_FOUND", "Associated rent schedule missing");
    }
    return { payment: existingPayment, schedule: existingSchedule, idempotentReplay: true };
  }

  const schedule = db.rentSchedules.find((r) => r.id === input.rentScheduleId);
  if (!schedule) throw new DomainError(404, "RENT_SCHEDULE_NOT_FOUND", "Rent schedule not found");
  const lease = db.leases.find((l) => l.id === schedule.leaseId);
  if (!lease) throw new DomainError(404, "LEASE_NOT_FOUND", "Lease not found");

  if (actor.role !== "admin" && actor.id !== lease.tenantId && actor.id !== lease.ownerId) {
    throw new DomainError(403, "FORBIDDEN_PAYMENT", "Not authorized to pay this lease rent schedule");
  }

  const remaining = Math.max(schedule.amountDue - schedule.amountPaid, 0);
  if (input.amount > remaining + 0.001) {
    throw new DomainError(
      400,
      "PAYMENT_EXCEEDS_BALANCE",
      `Payment ${input.amount} exceeds remaining due balance ${remaining}`
    );
  }

  const payment: Payment = {
    id: `pay-${crypto.randomUUID().slice(0, 8)}`,
    rentScheduleId: schedule.id,
    leaseId: lease.id,
    payerId: actor.id,
    amount: input.amount,
    currency: "INR",
    paymentType: "RENT",
    providerRef: `sandbox_pay_${Date.now()}`,
    idempotencyKey: input.idempotencyKey,
    status: "SUCCEEDED",
    createdAt: new Date().toISOString(),
  };

  schedule.amountPaid = Math.round((schedule.amountPaid + input.amount) * 100) / 100;
  if (schedule.amountPaid >= schedule.amountDue) {
    schedule.status = "PAID";
    schedule.paidAt = new Date().toISOString();
  } else {
    schedule.status = "PARTIAL";
  }

  db.payments.unshift(payment);
  db.documents.push({
    id: `doc-${crypto.randomUUID().slice(0, 8)}`,
    ownerUserId: lease.tenantId,
    unitId: lease.unitId,
    leaseId: lease.id,
    docType: "PAYMENT_RECEIPT",
    title: `Rent Receipt ${schedule.periodMonth} — INR ${input.amount}`,
    storageKey: `receipts/${payment.id}.pdf`,
    mimeType: "application/pdf",
    visibility: "LEASE_PARTIES",
    createdAt: new Date().toISOString(),
  });
  recordAudit(
    db,
    actor.id,
    "payment",
    payment.id,
    "RENT_PAYMENT_RECORDED",
    { rentScheduleId: schedule.id, amount: input.amount },
    requestId
  );
  persistStore(db);
  return { payment, schedule, idempotentReplay: false };
}

export function listAuthorizedDocuments(actor: SafeUser): DocumentRecord[] {
  const db = getStore();
  if (actor.role === "admin") return db.documents;
  return db.documents.filter((doc) => canAccessDocument(db, actor, doc));
}

export function getAuthorizedDocumentById(actor: SafeUser, docId: string): DocumentRecord {
  const db = getStore();
  const doc = db.documents.find((d) => d.id === docId);
  if (!doc) throw new DomainError(404, "DOCUMENT_NOT_FOUND", "Document not found");
  if (!canAccessDocument(db, actor, doc)) {
    throw new DomainError(403, "DOCUMENT_ACCESS_DENIED", "You are not authorized to access this document");
  }
  return doc;
}

function canAccessDocument(db: PropertySphereDatabase, actor: SafeUser, doc: DocumentRecord): boolean {
  if (actor.role === "admin") return true;
  if (doc.visibility === "ADMIN_ONLY") return false;
  if (doc.ownerUserId === actor.id) return true;

  const unit = db.units.find((u) => u.id === doc.unitId);
  const prop = unit ? db.properties.find((p) => p.id === unit.propertyId) : undefined;
  const isPropertyOwner = prop?.ownerId === actor.id;
  if (doc.visibility === "OWNER_ONLY") return isPropertyOwner;

  if (doc.visibility === "LEASE_PARTIES") {
    if (isPropertyOwner) return true;
    const lease = doc.leaseId ? db.leases.find((l) => l.id === doc.leaseId) : undefined;
    return lease?.tenantId === actor.id || lease?.ownerId === actor.id;
  }
  return false;
}

export function createMaintenanceTicket(
  actor: SafeUser,
  input: {
    unitId: string;
    title: string;
    description: string;
    category: MaintenanceRequest["category"];
    priority: MaintenanceRequest["priority"];
    estimatedCost: number;
  },
  requestId: string
) {
  requireRole(actor, ["active_tenant", "property_owner", "facility_manager", "admin"]);
  const db = getStore();
  const unit = db.units.find((u) => u.id === input.unitId);
  if (!unit) throw new DomainError(404, "UNIT_NOT_FOUND", "Unit not found");
  const activeLease = db.leases.find((l) => l.unitId === unit.id && l.status === "ACTIVE");
  if (actor.role === "active_tenant" && activeLease?.tenantId !== actor.id) {
    throw new DomainError(403, "NOT_UNIT_TENANT", "Tenants can only report maintenance for their active unit");
  }

  const prop = db.properties.find((p) => p.id === unit.propertyId);
  const ticket: MaintenanceRequest = {
    id: `mnt-${crypto.randomUUID().slice(0, 8)}`,
    unitId: unit.id,
    leaseId: activeLease?.id,
    reporterId: actor.id,
    assignedTo: prop?.facilityManagerId || "usr-facility-1",
    title: input.title,
    description: input.description,
    category: input.category,
    priority: input.priority,
    status: "OPEN",
    estimatedCost: input.estimatedCost,
    actualCost: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.maintenanceRequests.unshift(ticket);
  recordAudit(db, actor.id, "maintenance", ticket.id, "MAINTENANCE_CREATED", { priority: ticket.priority }, requestId);
  persistStore(db);
  return ticket;
}

export function updateMaintenanceTicket(
  actor: SafeUser,
  ticketId: string,
  input: { status?: MaintenanceRequest["status"]; assignedTo?: string; actualCost?: number },
  requestId: string
) {
  requireRole(actor, ["facility_manager", "property_owner", "admin"]);
  const db = getStore();
  const ticket = db.maintenanceRequests.find((m) => m.id === ticketId);
  if (!ticket) throw new DomainError(404, "MAINTENANCE_NOT_FOUND", "Maintenance request not found");
  if (input.status) ticket.status = input.status;
  if (input.assignedTo) ticket.assignedTo = input.assignedTo;
  if (input.actualCost !== undefined) ticket.actualCost = input.actualCost;
  ticket.updatedAt = new Date().toISOString();
  recordAudit(db, actor.id, "maintenance", ticket.id, "MAINTENANCE_UPDATED", input, requestId);
  persistStore(db);
  return ticket;
}

export function computePortfolioSummary(propertyId?: string) {
  const db = getStore();
  const targetProps = propertyId ? db.properties.filter((p) => p.id === propertyId) : db.properties;
  const propIds = new Set(targetProps.map((p) => p.id));
  const units = db.units.filter((u) => propIds.has(u.propertyId));
  const unitIds = new Set(units.map((u) => u.id));
  const leases = db.leases.filter((l) => unitIds.has(l.unitId));
  const leaseIds = new Set(leases.map((l) => l.id));
  const rents = db.rentSchedules.filter((r) => leaseIds.has(r.leaseId));
  const maint = db.maintenanceRequests.filter((m) => unitIds.has(m.unitId));

  const totalUnits = units.length;
  const occupiedUnits = units.filter((u) => u.status === "OCCUPIED").length;
  const maintenanceUnits = units.filter((u) => u.status === "MAINTENANCE").length;
  const rentableUnits = Math.max(totalUnits - maintenanceUnits, 1);
  const occupancyRatePct = Math.round((occupiedUnits / rentableUnits) * 10000) / 100;

  const totalMarketValue = targetProps.reduce((acc, p) => acc + p.estimatedMarketValue, 0) || 1;
  const annualizedGrossRent =
    units.filter((u) => u.status === "OCCUPIED").reduce((acc, u) => acc + u.monthlyRent, 0) * 12;
  const grossRentalYieldPct = Math.round((annualizedGrossRent / totalMarketValue) * 10000) / 100;

  const totalBilledRent = rents.reduce((acc, r) => acc + r.amountDue, 0);
  const totalCollectedRent = rents.reduce((acc, r) => acc + Math.min(r.amountPaid, r.amountDue), 0);
  const totalArrears = rents
    .filter((r) => r.status === "OVERDUE" || r.status === "PARTIAL")
    .reduce((acc, r) => acc + Math.max(r.amountDue - r.amountPaid, 0), 0);
  const arrearsRatePct = totalBilledRent > 0 ? Math.round((totalArrears / totalBilledRent) * 10000) / 100 : 0;

  const totalMaintenanceCost = maint.reduce((acc, m) => acc + (m.actualCost > 0 ? m.actualCost : m.estimatedCost), 0);
  const operatingExpenseRatio = 0.18;
  const noi = Math.max(annualizedGrossRent * (1 - operatingExpenseRatio) - totalMaintenanceCost, 0);
  const netRentalYieldPct = Math.round((noi / totalMarketValue) * 10000) / 100;
  const potentialRent = units.reduce((acc, u) => acc + u.monthlyRent, 0) * 12;
  const estimatedIncomeValuation = Math.round(
    Math.max(potentialRent * (1 - operatingExpenseRatio) - totalMaintenanceCost, 0) / 0.055
  );

  return {
    propertyCount: targetProps.length,
    totalUnits,
    occupiedUnits,
    vacantUnits: units.filter((u) => u.status === "VACANT" || u.status === "RESERVED").length,
    maintenanceUnits,
    occupancyRatePct,
    annualizedGrossRent,
    grossRentalYieldPct,
    netRentalYieldPct,
    totalBilledRent,
    totalCollectedRent,
    totalArrears,
    arrearsRatePct,
    totalMaintenanceCost,
    estimatedMarketValue: totalMarketValue,
    estimatedIncomeValuation,
  };
}
