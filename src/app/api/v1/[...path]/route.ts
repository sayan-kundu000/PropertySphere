import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  activateLease,
  computePortfolioSummary,
  createApplication,
  createLeaseDraft,
  createListing,
  createMaintenanceTicket,
  createProperty,
  createUnit,
  DomainError,
  getAuthorizedDocumentById,
  listAuthorizedDocuments,
  loginWithPassword,
  payRentIdempotent,
  recordAudit,
  refreshSession,
  registerAccount,
  requireRole,
  reviewApplication,
  revokeToken,
  searchListings,
  signLeaseSandbox,
  updateMaintenanceTicket,
  verifyAccessToken,
} from "@/lib/propertysphere/engine";
import { openApiSpec } from "@/lib/propertysphere/openapi";
import { getStore, persistStore, resetStore } from "@/lib/propertysphere/store";
import {
  createApplicationSchema,
  createDocumentSchema,
  createInquirySchema,
  createLeaseSchema,
  createListingSchema,
  createMaintenanceSchema,
  createPropertySchema,
  createUnitSchema,
  createVisitSchema,
  loginSchema,
  payRentSchema,
  registerSchema,
  reviewApplicationSchema,
  SafeUser,
  updateDepositSchema,
  updateMaintenanceSchema,
} from "@/lib/propertysphere/types";

function getBearerUser(req: NextRequest): SafeUser {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) {
    throw new DomainError(401, "UNAUTHORIZED", "Missing Bearer access token");
  }
  return verifyAccessToken(auth.slice(7).trim());
}

function getOptionalUser(req: NextRequest): SafeUser | null {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  try {
    return verifyAccessToken(auth.slice(7).trim());
  } catch {
    return null;
  }
}

function errorResponse(err: unknown, requestId: string) {
  if (err instanceof DomainError) {
    return NextResponse.json(
      { error: err.code, message: err.message, requestId },
      { status: err.statusCode, headers: { "X-Request-ID": requestId } }
    );
  }
  return NextResponse.json(
    { error: "INTERNAL_ERROR", message: "An unexpected server error occurred", requestId },
    { status: 500, headers: { "X-Request-ID": requestId } }
  );
}

async function parseJsonBody<T>(req: NextRequest, schema: { safeParse: (v: unknown) => { success: boolean; data?: T; error?: { issues: ReadonlyArray<{ message: string; path: ReadonlyArray<PropertyKey> }> } } }): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new DomainError(400, "INVALID_JSON", "Request body must be valid JSON");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success || !parsed.data) {
    const details = parsed.error?.issues.map((i) => `${i.path.map(String).join(".")}: ${i.message}`).join("; ") || "Validation error";
    throw new DomainError(400, "VALIDATION_ERROR", details);
  }
  return parsed.data;
}

async function tryProxyToExpress(req: NextRequest, subPath: string): Promise<NextResponse | null> {
  const expressUrl = process.env.EXPRESS_API_URL;
  if (!expressUrl || process.env.DISABLE_EXPRESS_PROXY === "true") return null;
  try {
    const target = `${expressUrl.replace(/\/$/, "")}/api/v1/${subPath}${req.nextUrl.search}`;
    const headers: Record<string, string> = {};
    const auth = req.headers.get("authorization");
    if (auth) headers["authorization"] = auth;
    const ct = req.headers.get("content-type");
    if (ct) headers["content-type"] = ct;
    const reqId = req.headers.get("x-request-id") || crypto.randomUUID();
    headers["x-request-id"] = reqId;
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.text();
    const res = await fetch(target, {
      method: req.method,
      headers,
      body,
      signal: AbortSignal.timeout(1500),
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: {
        "content-type": res.headers.get("content-type") || "application/json",
        "x-request-id": reqId,
        "x-upstream": "express-api",
      },
    });
  } catch {
    return null;
  }
}

async function handleRequest(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await context.params;
  const subPath = segments.join("/");
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();

  // Proxy to dedicated Express service if active locally/in Docker
  const proxied = await tryProxyToExpress(req, subPath);
  if (proxied) return proxied;

  try {
    const method = req.method.toUpperCase();
    const db = getStore();

    // Health, readiness, metrics & OpenAPI
    if (subPath === "health" && method === "GET") {
      return NextResponse.json({ status: "ok", service: "propertysphere-api", mode: "unified-runtime", requestId });
    }
    if (subPath === "ready" && method === "GET") {
      return NextResponse.json({ ready: true, storeUsers: db.users.length, activeLeases: db.leases.filter((l) => l.status === "ACTIVE").length });
    }
    if (subPath === "metrics" && method === "GET") {
      return NextResponse.json({
        properties: db.properties.length,
        units: db.units.length,
        activeListings: db.listings.filter((l) => l.status === "ACTIVE").length,
        activeLeases: db.leases.filter((l) => l.status === "ACTIVE").length,
        openMaintenance: db.maintenanceRequests.filter((m) => m.status !== "CLOSED" && m.status !== "RESOLVED").length,
        paymentsCount: db.payments.length,
      });
    }
    if (subPath === "openapi.json" && method === "GET") {
      return NextResponse.json(openApiSpec);
    }

    // Auth
    if (subPath === "auth/login" && method === "POST") {
      const body = await parseJsonBody(req, loginSchema);
      return NextResponse.json(loginWithPassword(body.email, body.password), { headers: { "X-Request-ID": requestId } });
    }
    if (subPath === "auth/register" && method === "POST") {
      const body = await parseJsonBody(req, registerSchema);
      return NextResponse.json(registerAccount(body), { status: 201, headers: { "X-Request-ID": requestId } });
    }
    if (subPath === "auth/refresh" && method === "POST") {
      let raw: { refreshToken?: string };
      try {
        raw = (await req.json()) as { refreshToken?: string };
      } catch {
        throw new DomainError(400, "INVALID_JSON", "Invalid JSON");
      }
      if (!raw.refreshToken) throw new DomainError(400, "MISSING_REFRESH_TOKEN", "refreshToken is required");
      return NextResponse.json(refreshSession(raw.refreshToken));
    }
    if (subPath === "auth/logout" && method === "POST") {
      const auth = req.headers.get("authorization") || "";
      if (auth.startsWith("Bearer ")) revokeToken(auth.slice(7).trim());
      return NextResponse.json({ ok: true, revoked: true });
    }
    if (subPath === "auth/me" && method === "GET") {
      return NextResponse.json({ user: getBearerUser(req) });
    }

    // Properties & Units
    if (subPath === "properties" && method === "GET") {
      const city = req.nextUrl.searchParams.get("city")?.toLowerCase();
      const props = city ? db.properties.filter((p) => p.city.toLowerCase() === city) : db.properties;
      return NextResponse.json({ items: props, total: props.length });
    }
    if (subPath === "properties" && method === "POST") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, createPropertySchema);
      return NextResponse.json({ item: createProperty(actor, body, requestId) }, { status: 201 });
    }
    if (subPath === "units" && method === "GET") {
      const propertyId = req.nextUrl.searchParams.get("propertyId");
      const items = propertyId ? db.units.filter((u) => u.propertyId === propertyId) : db.units;
      return NextResponse.json({ items, total: items.length });
    }
    if (subPath === "units" && method === "POST") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, createUnitSchema);
      return NextResponse.json({ item: createUnit(actor, body, requestId) }, { status: 201 });
    }

    // Listings & Geospatial Search
    if (subPath === "listings" && method === "GET") {
      const sp = req.nextUrl.searchParams;
      const items = searchListings({
        city: sp.get("city") || undefined,
        q: sp.get("q") || undefined,
        maxRent: sp.get("maxRent") ? Number(sp.get("maxRent")) : undefined,
        minBedrooms: sp.get("minBedrooms") ? Number(sp.get("minBedrooms")) : undefined,
        originLat: sp.get("lat") ? Number(sp.get("lat")) : undefined,
        originLng: sp.get("lng") ? Number(sp.get("lng")) : undefined,
        radiusKm: sp.get("radiusKm") ? Number(sp.get("radiusKm")) : undefined,
        onlyActive: sp.get("includeAll") === "true" ? false : true,
      });
      return NextResponse.json({ items, total: items.length });
    }
    if (subPath === "listings" && method === "POST") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, createListingSchema);
      return NextResponse.json({ item: createListing(actor, body, requestId) }, { status: 201 });
    }

    // Inquiries & Site Visits
    if (subPath === "inquiries" && method === "GET") {
      const actor = getBearerUser(req);
      const items =
        actor.role === "admin" || actor.role === "broker" || actor.role === "property_owner"
          ? db.inquiries
          : db.inquiries.filter((i) => i.tenantId === actor.id);
      return NextResponse.json({ items, total: items.length });
    }
    if (subPath === "inquiries" && method === "POST") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, createInquirySchema);
      const listing = db.listings.find((l) => l.id === body.listingId);
      if (!listing) throw new DomainError(404, "LISTING_NOT_FOUND", "Listing not found");
      const inquiry = {
        id: `inq-${crypto.randomUUID().slice(0, 8)}`,
        listingId: listing.id,
        tenantId: actor.id,
        brokerId: listing.brokerId,
        message: body.message,
        preferredMoveIn: body.preferredMoveIn,
        status: "NEW" as const,
        createdAt: new Date().toISOString(),
      };
      db.inquiries.unshift(inquiry);
      recordAudit(db, actor.id, "inquiry", inquiry.id, "INQUIRY_CREATED", { listingId: listing.id }, requestId);
      persistStore(db);
      return NextResponse.json({ item: inquiry }, { status: 201 });
    }

    if (subPath === "visits" && method === "GET") {
      const actor = getBearerUser(req);
      const items =
        actor.role === "admin" || actor.role === "broker" || actor.role === "property_owner"
          ? db.visits
          : db.visits.filter((v) => v.tenantId === actor.id);
      return NextResponse.json({ items, total: items.length });
    }
    if (subPath === "visits" && method === "POST") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, createVisitSchema);
      const listing = db.listings.find((l) => l.id === body.listingId);
      if (!listing) throw new DomainError(404, "LISTING_NOT_FOUND", "Listing not found");
      const visit = {
        id: `vis-${crypto.randomUUID().slice(0, 8)}`,
        listingId: listing.id,
        tenantId: actor.id,
        brokerId: listing.brokerId,
        scheduledAt: body.scheduledAt,
        status: "REQUESTED" as const,
        notes: body.notes,
        createdAt: new Date().toISOString(),
      };
      db.visits.unshift(visit);
      recordAudit(db, actor.id, "visit", visit.id, "VISIT_REQUESTED", { listingId: listing.id }, requestId);
      persistStore(db);
      return NextResponse.json({ item: visit }, { status: 201 });
    }
    const visitStatusMatch = subPath.match(/^visits\/([^/]+)\/confirm$/);
    if (visitStatusMatch && method === "PATCH") {
      const actor = getBearerUser(req);
      requireRole(actor, ["broker", "property_owner", "admin"]);
      const visit = db.visits.find((v) => v.id === visitStatusMatch[1]);
      if (!visit) throw new DomainError(404, "VISIT_NOT_FOUND", "Site visit not found");
      visit.status = "CONFIRMED";
      persistStore(db);
      return NextResponse.json({ item: visit });
    }

    // Applications
    if (subPath === "applications" && method === "GET") {
      const actor = getBearerUser(req);
      const items =
        actor.role === "admin" || actor.role === "broker" || actor.role === "property_owner"
          ? db.applications
          : db.applications.filter((a) => a.applicantId === actor.id);
      return NextResponse.json({ items, total: items.length });
    }
    if (subPath === "applications" && method === "POST") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, createApplicationSchema);
      return NextResponse.json({ item: createApplication(actor, body, requestId) }, { status: 201 });
    }
    const reviewMatch = subPath.match(/^applications\/([^/]+)\/review$/);
    if (reviewMatch && method === "PATCH") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, reviewApplicationSchema);
      return NextResponse.json({ item: reviewApplication(actor, reviewMatch[1], body, requestId) });
    }

    // Leases & E-Signature & Activation
    if (subPath === "leases" && method === "GET") {
      const actor = getBearerUser(req);
      const items =
        actor.role === "admin" || actor.role === "broker" || actor.role === "facility_manager"
          ? db.leases
          : db.leases.filter((l) => l.ownerId === actor.id || l.tenantId === actor.id);
      return NextResponse.json({ items, total: items.length });
    }
    if (subPath === "leases" && method === "POST") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, createLeaseSchema);
      return NextResponse.json({ item: createLeaseDraft(actor, body, requestId) }, { status: 201 });
    }
    const signMatch = subPath.match(/^leases\/([^/]+)\/sign$/);
    if (signMatch && method === "POST") {
      const actor = getBearerUser(req);
      return NextResponse.json({ item: signLeaseSandbox(actor, signMatch[1], requestId) });
    }
    const activateMatch = subPath.match(/^leases\/([^/]+)\/activate$/);
    if (activateMatch && method === "POST") {
      const actor = getBearerUser(req);
      return NextResponse.json({ item: activateLease(actor, activateMatch[1], requestId) });
    }

    // Rent Schedules, Deposits, Payments
    if (subPath === "rent-schedules" && method === "GET") {
      const actor = getBearerUser(req);
      const visibleLeaseIds = new Set(
        db.leases
          .filter((l) => actor.role === "admin" || actor.role === "broker" || l.ownerId === actor.id || l.tenantId === actor.id)
          .map((l) => l.id)
      );
      const items = db.rentSchedules.filter((r) => visibleLeaseIds.has(r.leaseId));
      return NextResponse.json({ items, total: items.length });
    }
    if (subPath === "deposits" && method === "GET") {
      const actor = getBearerUser(req);
      const items =
        actor.role === "admin" || actor.role === "property_owner"
          ? db.deposits
          : db.deposits.filter((d) => d.tenantId === actor.id);
      return NextResponse.json({ items, total: items.length });
    }
    const depMatch = subPath.match(/^deposits\/([^/]+)$/);
    if (depMatch && method === "PATCH") {
      const actor = getBearerUser(req);
      requireRole(actor, ["property_owner", "admin"]);
      const body = await parseJsonBody(req, updateDepositSchema);
      const dep = db.deposits.find((d) => d.id === depMatch[1]);
      if (!dep) throw new DomainError(404, "DEPOSIT_NOT_FOUND", "Deposit record not found");
      dep.deductions = body.deductions;
      dep.refundedAmount = body.refundedAmount;
      dep.status = body.status;
      dep.notes = body.notes;
      dep.updatedAt = new Date().toISOString();
      persistStore(db);
      return NextResponse.json({ item: dep });
    }
    if (subPath === "payments" && method === "GET") {
      const actor = getBearerUser(req);
      const items =
        actor.role === "admin" || actor.role === "property_owner"
          ? db.payments
          : db.payments.filter((p) => p.payerId === actor.id);
      return NextResponse.json({ items, total: items.length });
    }
    if (subPath === "payments" && method === "POST") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, payRentSchema);
      const result = payRentIdempotent(actor, body, requestId);
      return NextResponse.json(result, { status: result.idempotentReplay ? 200 : 201 });
    }

    // Maintenance
    if (subPath === "maintenance" && method === "GET") {
      const actor = getBearerUser(req);
      const items =
        actor.role === "admin" || actor.role === "facility_manager" || actor.role === "property_owner"
          ? db.maintenanceRequests
          : db.maintenanceRequests.filter((m) => m.reporterId === actor.id);
      return NextResponse.json({ items, total: items.length });
    }
    if (subPath === "maintenance" && method === "POST") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, createMaintenanceSchema);
      return NextResponse.json({ item: createMaintenanceTicket(actor, body, requestId) }, { status: 201 });
    }
    const maintMatch = subPath.match(/^maintenance\/([^/]+)$/);
    if (maintMatch && method === "PATCH") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, updateMaintenanceSchema);
      return NextResponse.json({ item: updateMaintenanceTicket(actor, maintMatch[1], body, requestId) });
    }

    // Documents (Strict RBAC + Lease Ownership Check)
    if (subPath === "documents" && method === "GET") {
      const actor = getBearerUser(req);
      const items = listAuthorizedDocuments(actor);
      return NextResponse.json({ items, total: items.length });
    }
    if (subPath === "documents" && method === "POST") {
      const actor = getBearerUser(req);
      const body = await parseJsonBody(req, createDocumentSchema);
      const doc = {
        id: `doc-${crypto.randomUUID().slice(0, 8)}`,
        ownerUserId: actor.id,
        unitId: body.unitId,
        leaseId: body.leaseId,
        docType: body.docType,
        title: body.title,
        storageKey: `uploads/${actor.id}/${crypto.randomUUID().slice(0, 8)}.pdf`,
        mimeType: "application/pdf",
        visibility: body.visibility,
        createdAt: new Date().toISOString(),
      };
      db.documents.unshift(doc);
      persistStore(db);
      return NextResponse.json({ item: doc }, { status: 201 });
    }
    const docMatch = subPath.match(/^documents\/([^/]+)$/);
    if (docMatch && method === "GET") {
      const actor = getBearerUser(req);
      return NextResponse.json({ item: getAuthorizedDocumentById(actor, docMatch[1]) });
    }

    // Analytics & Audit Logs & Notifications
    if (subPath === "analytics/portfolio" && method === "GET") {
      const propertyId = req.nextUrl.searchParams.get("propertyId") || undefined;
      return NextResponse.json({ summary: computePortfolioSummary(propertyId) });
    }
    if (subPath === "audit-logs" && method === "GET") {
      const actor = getBearerUser(req);
      requireRole(actor, ["admin", "property_owner", "broker"]);
      return NextResponse.json({ items: db.auditLogs.slice(0, 50) });
    }
    if (subPath === "notifications" && method === "GET") {
      const actor = getOptionalUser(req);
      const items = actor
        ? db.notifications.filter((n) => actor.role === "admin" || n.recipientId === actor.id)
        : [];
      return NextResponse.json({ items });
    }
    if (subPath === "demo/reset" && method === "POST") {
      const actor = getBearerUser(req);
      requireRole(actor, ["admin"]);
      const fresh = resetStore();
      return NextResponse.json({ ok: true, users: fresh.users.length });
    }

    return NextResponse.json({ error: "NOT_FOUND", message: `Unknown route /api/v1/${subPath}`, requestId }, { status: 404 });
  } catch (err) {
    return errorResponse(err, requestId);
  }
}

export const GET = handleRequest;
export const POST = handleRequest;
export const PATCH = handleRequest;
export const PUT = handleRequest;
export const DELETE = handleRequest;
