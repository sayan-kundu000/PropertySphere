import os from "os";
import path from "path";
process.env.PROPERTYSPHERE_STORE_PATH = path.join(os.tmpdir(), `propertysphere_test_${process.pid}.json`);

import { beforeEach, describe, expect, it } from "vitest";
import {
  activateLease,
  computePortfolioSummary,
  createApplication,
  createLeaseDraft,
  DomainError,
  getAuthorizedDocumentById,
  loginWithPassword,
  payRentIdempotent,
  refreshSession,
  reviewApplication,
  revokeToken,
  searchListings,
  signLeaseSandbox,
  verifyAccessToken,
} from "../src/lib/propertysphere/engine";
import { resetStore } from "../src/lib/propertysphere/store";

describe("PropertySphere Unified Domain Engine", () => {
  beforeEach(() => {
    resetStore();
  });

  it("authenticates, refreshes tokens, and enforces revocation", () => {
    const auth = loginWithPassword("owner@propertysphere.dev", "Demo@1234");
    expect(auth.user.role).toBe("property_owner");
    const verified = verifyAccessToken(auth.accessToken);
    expect(verified.email).toBe("owner@propertysphere.dev");

    const refreshed = refreshSession(auth.refreshToken);
    expect(refreshed.accessToken).not.toBe(auth.accessToken);

    // Reusing rotated refresh token must fail
    expect(() => refreshSession(auth.refreshToken)).toThrow(DomainError);

    revokeToken(refreshed.accessToken);
    expect(() => verifyAccessToken(refreshed.accessToken)).toThrow(DomainError);
  });

  it("performs geospatial radius filtering with Haversine distances", () => {
    const blrMatches = searchListings({
      originLat: 12.9716,
      originLng: 77.6412,
      radiusKm: 30,
    });
    expect(blrMatches.length).toBe(1);
    expect(blrMatches[0].property.city).toBe("Bengaluru");
    expect(blrMatches[0].distanceKm).toBe(0);
  });

  it("enforces complete rental lifecycle and capstone non-overlap rule", () => {
    const prospect = loginWithPassword("prospect@propertysphere.dev", "Demo@1234").user;
    const broker = loginWithPassword("broker@propertysphere.dev", "Demo@1234").user;
    const owner = loginWithPassword("owner@propertysphere.dev", "Demo@1234").user;

    // Duplicate application on unit-102 (seed app-2 already exists for prospect!) must be rejected
    expect(() =>
      createApplication(
        prospect,
        {
          listingId: "lst-1",
          monthlyIncome: 240000,
          employmentStatus: "Architect",
          desiredStartDate: "2026-12-15",
          desiredMonths: 12,
        },
        "req-1"
      )
    ).toThrow(/already have an active application/i);

    // Cannot create lease before app-2 is APPROVED
    expect(() =>
      createLeaseDraft(owner, { applicationId: "app-2", startDate: "2026-12-15", endDate: "2027-12-14" }, "req-2")
    ).toThrow(/cannot become a tenancy before approval/i);

    reviewApplication(broker, "app-2", { status: "APPROVED", reviewNotes: "Verified" }, "req-3");
    const draft = createLeaseDraft(
      owner,
      { applicationId: "app-2", startDate: "2026-12-15", endDate: "2027-12-14" },
      "req-4"
    );

    // Cannot activate before e-sign sandbox
    expect(() => activateLease(owner, draft.id, "req-5")).toThrow(/sandbox e-signature/i);

    signLeaseSandbox(prospect, draft.id, "req-6");
    const active = activateLease(owner, draft.id, "req-7");
    expect(active.status).toBe("ACTIVE");
  });

  it("blocks cross-tenant document access and enforces payment idempotency", () => {
    const prospect = loginWithPassword("prospect@propertysphere.dev", "Demo@1234").user;
    const tenant = loginWithPassword("tenant@propertysphere.dev", "Demo@1234").user;

    expect(() => getAuthorizedDocumentById(prospect, "doc-1")).toThrow(/not authorized/i);
    expect(getAuthorizedDocumentById(tenant, "doc-1").id).toBe("doc-1");

    const p1 = payRentIdempotent(
      tenant,
      { rentScheduleId: "rent-3", amount: 46000, idempotencyKey: "vitest-pay-1" },
      "req-8"
    );
    expect(p1.idempotentReplay).toBe(false);
    expect(p1.schedule.status).toBe("PAID");

    const p2 = payRentIdempotent(
      tenant,
      { rentScheduleId: "rent-3", amount: 46000, idempotencyKey: "vitest-pay-1" },
      "req-9"
    );
    expect(p2.idempotentReplay).toBe(true);
    expect(p2.schedule.amountPaid).toBe(46000);

    const summary = computePortfolioSummary();
    expect(summary.totalArrears).toBe(0);
  });
});
