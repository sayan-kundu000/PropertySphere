import crypto from "crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createExpressApp, createSeedState } from "../src/app.js";

async function loginAs(app: ReturnType<typeof createExpressApp>, email: string) {
  const res = await request(app).post("/api/v1/auth/login").send({ email, password: "Demo@1234" });
  expect(res.status).toBe(200);
  return res.body.accessToken as string;
}

describe("PropertySphere Express Core API (Assessments 02, 04, 07, 08, 12, 15)", () => {
  it("serves health, metrics, and public active listings", async () => {
    const app = createExpressApp(createSeedState());
    const health = await request(app).get("/health");
    expect(health.status).toBe(200);
    expect(health.body.status).toBe("ok");

    const listings = await request(app).get("/api/v1/listings?maxRent=65000");
    expect(listings.status).toBe(200);
    expect(listings.body.items.length).toBe(1);
  });

  it("enforces RBAC & document ownership isolation (no cross-tenant or private owner exposure)", async () => {
    const app = createExpressApp(createSeedState());
    const prospectToken = await loginAs(app, "prospect@propertysphere.dev");
    const ownerToken = await loginAs(app, "owner@propertysphere.dev");

    // Prospective tenant cannot access tenant-1's lease document or owner-only document
    const forbidden1 = await request(app).get("/api/v1/documents/doc-1").set("Authorization", `Bearer ${prospectToken}`);
    expect(forbidden1.status).toBe(403);

    const forbidden2 = await request(app).get("/api/v1/documents/doc-2").set("Authorization", `Bearer ${prospectToken}`);
    expect(forbidden2.status).toBe(403);

    // Owner CAN access own private document
    const allowedOwner = await request(app).get("/api/v1/documents/doc-2").set("Authorization", `Bearer ${ownerToken}`);
    expect(allowedOwner.status).toBe(200);
  });

  it("blocks duplicate active applications and unapproved/unsigned lease activation", async () => {
    const app = createExpressApp(createSeedState());
    const prospectToken = await loginAs(app, "prospect@propertysphere.dev");
    const brokerToken = await loginAs(app, "broker@propertysphere.dev");
    const ownerToken = await loginAs(app, "owner@propertysphere.dev");

    const firstApp = await request(app)
      .post("/api/v1/applications")
      .set("Authorization", `Bearer ${prospectToken}`)
      .send({ listingId: "lst-1" });
    expect(firstApp.status).toBe(201);

    // Duplicate active application blocked with 409
    const dupApp = await request(app)
      .post("/api/v1/applications")
      .set("Authorization", `Bearer ${prospectToken}`)
      .send({ listingId: "lst-1" });
    expect(dupApp.status).toBe(409);

    // Cannot create lease before application is APPROVED
    const prematureLease = await request(app)
      .post("/api/v1/leases")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ applicationId: firstApp.body.item.id, startDate: "2026-12-20", endDate: "2027-12-19" });
    expect(prematureLease.status).toBe(400);

    // Approve application -> create lease draft -> activation fails before e-sign -> sign -> activate succeeds
    await request(app)
      .patch(`/api/v1/applications/${firstApp.body.item.id}/review`)
      .set("Authorization", `Bearer ${brokerToken}`)
      .send({ status: "APPROVED" });

    const draft = await request(app)
      .post("/api/v1/leases")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ applicationId: firstApp.body.item.id, startDate: "2026-12-20", endDate: "2027-12-19" });
    expect(draft.status).toBe(201);

    const failAct = await request(app)
      .post(`/api/v1/leases/${draft.body.item.id}/activate`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(failAct.status).toBe(400);

    await request(app)
      .post(`/api/v1/leases/${draft.body.item.id}/sign`)
      .set("Authorization", `Bearer ${prospectToken}`);

    const act = await request(app)
      .post(`/api/v1/leases/${draft.body.item.id}/activate`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(act.status).toBe(200);
    expect(act.body.item.status).toBe("ACTIVE");
  });

  it("prevents overlapping active leases on the same unit (Capstone Invariant)", async () => {
    const state = createSeedState();
    state.applications.push({
      id: "app-overlap",
      listingId: "lst-4",
      unitId: "unit-101",
      applicantId: "usr-prospect-1",
      status: "APPROVED",
    });
    const app = createExpressApp(state);
    const ownerToken = await loginAs(app, "owner@propertysphere.dev");

    const overlapRes = await request(app)
      .post("/api/v1/leases")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ applicationId: "app-overlap", startDate: "2027-01-01", endDate: "2027-12-31" });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.body.error).toBe("OVERLAPPING_ACTIVE_LEASE");
  });

  it("enforces idempotent rent payment processing and HMAC webhook verification", async () => {
    const app = createExpressApp(createSeedState());
    const tenantToken = await loginAs(app, "tenant@propertysphere.dev");

    const p1 = await request(app)
      .post("/api/v1/payments")
      .set("Authorization", `Bearer ${tenantToken}`)
      .send({ rentScheduleId: "rent-3", amount: 46000, idempotencyKey: "idem-key-dec-001" });
    expect(p1.status).toBe(201);
    expect(p1.body.schedule.status).toBe("PAID");

    // Retry with same idempotencyKey returns replay without double charge
    const p2 = await request(app)
      .post("/api/v1/payments")
      .set("Authorization", `Bearer ${tenantToken}`)
      .send({ rentScheduleId: "rent-3", amount: 46000, idempotencyKey: "idem-key-dec-001" });
    expect(p2.status).toBe(200);
    expect(p2.body.idempotentReplay).toBe(true);
    expect(p2.body.schedule.amountPaid).toBe(46000);

    // Webhook signature check
    const payload = { event: "payment.succeeded", id: "evt_1" };
    const badHook = await request(app).post("/api/v1/webhooks/payment-sandbox").send(payload);
    expect(badHook.status).toBe(401);

    const sig = crypto.createHmac("sha256", "replace_with_sandbox_webhook_secret").update(JSON.stringify(payload)).digest("hex");
    const okHook = await request(app).post("/api/v1/webhooks/payment-sandbox").set("x-webhook-signature", sig).send(payload);
    expect(okHook.status).toBe(200);
    expect(okHook.body.verified).toBe(true);
  });
});
