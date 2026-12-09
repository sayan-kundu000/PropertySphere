import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import type { PropertySphereDatabase } from "./types";

const STORE_PATH =
  process.env.PROPERTYSPHERE_STORE_PATH ||
  path.join(process.env.TMPDIR || process.env.TEMP || "/tmp", "propertysphere_runtime_v1.json");

function createInitialSeed(): PropertySphereDatabase {
  // Deterministic password hash for demo accounts ("Demo@1234")
  const demoHash = bcrypt.hashSync("Demo@1234", 8);

  return {
    users: [
      {
        id: "usr-owner-1",
        email: "owner@propertysphere.dev",
        passwordHash: demoHash,
        fullName: "Aarav Mehta",
        role: "property_owner",
        phone: "+91-9800000001",
        isActive: true,
        createdAt: "2026-10-01T08:00:00.000Z",
      },
      {
        id: "usr-broker-1",
        email: "broker@propertysphere.dev",
        passwordHash: demoHash,
        fullName: "Priya Sharma",
        role: "broker",
        phone: "+91-9800000002",
        isActive: true,
        createdAt: "2026-10-01T08:00:00.000Z",
      },
      {
        id: "usr-prospect-1",
        email: "prospect@propertysphere.dev",
        passwordHash: demoHash,
        fullName: "Rohan Verma",
        role: "prospective_tenant",
        phone: "+91-9800000003",
        isActive: true,
        createdAt: "2026-10-01T08:00:00.000Z",
      },
      {
        id: "usr-tenant-1",
        email: "tenant@propertysphere.dev",
        passwordHash: demoHash,
        fullName: "Ananya Nair",
        role: "active_tenant",
        phone: "+91-9800000004",
        isActive: true,
        createdAt: "2026-10-01T08:00:00.000Z",
      },
      {
        id: "usr-facility-1",
        email: "facility@propertysphere.dev",
        passwordHash: demoHash,
        fullName: "Vikram Rao",
        role: "facility_manager",
        phone: "+91-9800000005",
        isActive: true,
        createdAt: "2026-10-01T08:00:00.000Z",
      },
      {
        id: "usr-admin-1",
        email: "admin@propertysphere.dev",
        passwordHash: demoHash,
        fullName: "Kavita Iyer",
        role: "admin",
        phone: "+91-9800000006",
        isActive: true,
        createdAt: "2026-10-01T08:00:00.000Z",
      },
    ],
    revokedTokens: [],
    properties: [
      {
        id: "prop-1",
        ownerId: "usr-owner-1",
        brokerId: "usr-broker-1",
        facilityManagerId: "usr-facility-1",
        name: "Emerald Heights Residences",
        propertyType: "apartment",
        addressLine: "14 Indiranagar 100ft Road",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560038",
        latitude: 12.9716,
        longitude: 77.6412,
        estimatedMarketValue: 18500000,
        amenities: ["EV Charging", "24x7 Security", "Solar Roof", "Co-working Lounge"],
        createdAt: "2026-10-02T09:00:00.000Z",
      },
      {
        id: "prop-2",
        ownerId: "usr-owner-1",
        brokerId: "usr-broker-1",
        facilityManagerId: "usr-facility-1",
        name: "Harborview Tech Lofts",
        propertyType: "studio",
        addressLine: "88 Bandra West Carter Road",
        city: "Mumbai",
        state: "Maharashtra",
        postalCode: "400050",
        latitude: 19.0607,
        longitude: 72.8266,
        estimatedMarketValue: 26000000,
        amenities: ["Sea Deck", "Gym", "Fiber Internet", "Concierge"],
        createdAt: "2026-10-03T09:00:00.000Z",
      },
      {
        id: "prop-3",
        ownerId: "usr-owner-1",
        brokerId: "usr-broker-1",
        facilityManagerId: "usr-facility-1",
        name: "Parkside Courtyard Villas",
        propertyType: "townhouse",
        addressLine: "42 Koregaon Park Lane 7",
        city: "Pune",
        state: "Maharashtra",
        postalCode: "411001",
        latitude: 18.5362,
        longitude: 73.894,
        estimatedMarketValue: 14200000,
        amenities: ["Private Garden", "Power Backup", "Rainwater Harvesting"],
        createdAt: "2026-10-04T09:00:00.000Z",
      },
      {
        id: "prop-4",
        ownerId: "usr-owner-1",
        brokerId: "usr-broker-1",
        facilityManagerId: "usr-facility-1",
        name: "Koramangala Atrium Suites",
        propertyType: "apartment",
        addressLine: "27 4th Block Inner Ring Road",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560034",
        latitude: 12.9352,
        longitude: 77.6245,
        estimatedMarketValue: 16200000,
        amenities: ["Rooftop Terrace", "Smart Locks", "Covered Parking"],
        createdAt: "2026-10-05T09:00:00.000Z",
      },
    ],
    units: [
      {
        id: "unit-101",
        propertyId: "prop-1",
        unitNumber: "A-101",
        floorNumber: 1,
        bedrooms: 2,
        bathrooms: 2,
        areaSqft: 1250,
        monthlyRent: 46000,
        securityDepositAmount: 138000,
        status: "OCCUPIED",
      },
      {
        id: "unit-102",
        propertyId: "prop-1",
        unitNumber: "A-204",
        floorNumber: 2,
        bedrooms: 3,
        bathrooms: 2.5,
        areaSqft: 1620,
        monthlyRent: 62000,
        securityDepositAmount: 186000,
        status: "VACANT",
      },
      {
        id: "unit-201",
        propertyId: "prop-2",
        unitNumber: "B-402",
        floorNumber: 4,
        bedrooms: 1,
        bathrooms: 1,
        areaSqft: 780,
        monthlyRent: 58000,
        securityDepositAmount: 174000,
        status: "VACANT",
      },
      {
        id: "unit-301",
        propertyId: "prop-3",
        unitNumber: "V-07",
        floorNumber: 1,
        bedrooms: 3,
        bathrooms: 3,
        areaSqft: 2100,
        monthlyRent: 72000,
        securityDepositAmount: 216000,
        status: "VACANT",
      },
      {
        id: "unit-401",
        propertyId: "prop-4",
        unitNumber: "K-305",
        floorNumber: 3,
        bedrooms: 2,
        bathrooms: 2,
        areaSqft: 1180,
        monthlyRent: 44000,
        securityDepositAmount: 132000,
        status: "MAINTENANCE",
      },
    ],
    listings: [
      {
        id: "lst-1",
        unitId: "unit-102",
        brokerId: "usr-broker-1",
        title: "Sunlit 3BHK Corner Residence on 100ft Road",
        description:
          "Spacious 3-bedroom residence with EV charging bay, modular kitchen, acoustic glazing, and direct metro access in Indiranagar.",
        askingRent: 62000,
        availableFrom: "2026-12-15",
        status: "ACTIVE",
        furnishedStatus: "SEMI_FURNISHED",
        createdAt: "2026-11-10T10:00:00.000Z",
      },
      {
        id: "lst-2",
        unitId: "unit-201",
        brokerId: "usr-broker-1",
        title: "Carter Road Sea-Breeze Studio Tech Loft",
        description:
          "Designer turnkey studio overlooking Bandra promenade with symmetric gigabit fiber, ergonomic workstation, and 24/7 concierge.",
        askingRent: 58000,
        availableFrom: "2026-12-12",
        status: "ACTIVE",
        furnishedStatus: "FULLY_FURNISHED",
        createdAt: "2026-11-12T10:00:00.000Z",
      },
      {
        id: "lst-3",
        unitId: "unit-301",
        brokerId: "usr-broker-1",
        title: "Parkside 3BHK Private Garden Townhouse",
        description:
          "Tree-lined courtyard villa in Koregaon Park with private patio, solar backup, and serene workspace alcove.",
        askingRent: 72000,
        availableFrom: "2027-01-01",
        status: "ACTIVE",
        furnishedStatus: "SEMI_FURNISHED",
        createdAt: "2026-11-15T10:00:00.000Z",
      },
      {
        id: "lst-4",
        unitId: "unit-101",
        brokerId: "usr-broker-1",
        title: "Emerald Heights 2BHK Executive Suite",
        description: "Currently leased executive 2BHK apartment with north-facing balcony and smart climate control.",
        askingRent: 46000,
        availableFrom: "2027-10-01",
        status: "LEASED",
        furnishedStatus: "SEMI_FURNISHED",
        createdAt: "2026-09-15T10:00:00.000Z",
      },
    ],
    inquiries: [
      {
        id: "inq-1",
        listingId: "lst-1",
        tenantId: "usr-prospect-1",
        brokerId: "usr-broker-1",
        message: "Interested in a 12-month corporate lease starting mid-December. Is EV parking included?",
        preferredMoveIn: "2026-12-15",
        status: "QUALIFIED",
        createdAt: "2026-12-01T11:20:00.000Z",
      },
    ],
    visits: [
      {
        id: "vis-1",
        listingId: "lst-1",
        tenantId: "usr-prospect-1",
        brokerId: "usr-broker-1",
        scheduledAt: "2026-12-10T15:00:00.000Z",
        status: "CONFIRMED",
        notes: "Prospective tenant bringing family for walkthrough.",
        createdAt: "2026-12-02T09:00:00.000Z",
      },
    ],
    applications: [
      {
        id: "app-1",
        listingId: "lst-4",
        unitId: "unit-101",
        applicantId: "usr-tenant-1",
        monthlyIncome: 195000,
        employmentStatus: "Senior Product Engineer",
        desiredStartDate: "2026-10-01",
        desiredMonths: 12,
        status: "APPROVED",
        reviewerId: "usr-broker-1",
        reviewNotes: "Income verified > 4x rent; strong landlord reference.",
        createdAt: "2026-09-20T12:00:00.000Z",
      },
      {
        id: "app-2",
        listingId: "lst-1",
        unitId: "unit-102",
        applicantId: "usr-prospect-1",
        monthlyIncome: 240000,
        employmentStatus: "Staff Cloud Architect",
        desiredStartDate: "2026-12-15",
        desiredMonths: 12,
        status: "UNDER_REVIEW",
        reviewerId: "usr-broker-1",
        reviewNotes: "Credit check completed; awaiting final broker approval.",
        createdAt: "2026-12-03T14:30:00.000Z",
      },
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
        securityDeposit: 138000,
        esignStatus: "SIGNED_SANDBOX",
        esignEnvelopeId: "env-sandbox-2026-1001",
        status: "ACTIVE",
        activatedAt: "2026-10-01T09:00:00.000Z",
        createdAt: "2026-09-25T11:00:00.000Z",
      },
    ],
    rentSchedules: [
      {
        id: "rent-1",
        leaseId: "lease-1",
        periodMonth: "2026-10",
        dueDate: "2026-10-05",
        amountDue: 46000,
        amountPaid: 46000,
        status: "PAID",
        paidAt: "2026-10-04T10:15:00.000Z",
      },
      {
        id: "rent-2",
        leaseId: "lease-1",
        periodMonth: "2026-11",
        dueDate: "2026-11-05",
        amountDue: 46000,
        amountPaid: 46000,
        status: "PAID",
        paidAt: "2026-11-04T09:42:00.000Z",
      },
      {
        id: "rent-3",
        leaseId: "lease-1",
        periodMonth: "2026-12",
        dueDate: "2026-12-05",
        amountDue: 46000,
        amountPaid: 0,
        status: "OVERDUE",
      },
      {
        id: "rent-4",
        leaseId: "lease-1",
        periodMonth: "2027-01",
        dueDate: "2027-01-05",
        amountDue: 46000,
        amountPaid: 0,
        status: "PENDING",
      },
    ],
    deposits: [
      {
        id: "dep-1",
        leaseId: "lease-1",
        tenantId: "usr-tenant-1",
        amountHeld: 138000,
        deductions: 0,
        refundedAmount: 0,
        status: "HELD",
        notes: "3 months refundable security deposit held in escrow sandbox.",
        updatedAt: "2026-10-01T09:00:00.000Z",
      },
    ],
    maintenanceRequests: [
      {
        id: "mnt-1",
        unitId: "unit-101",
        leaseId: "lease-1",
        reporterId: "usr-tenant-1",
        assignedTo: "usr-facility-1",
        title: "Master Bedroom HVAC Filter & Thermostat Calibration",
        description: "Split AC cooling drops after 2 hours and digital thermostat flickers intermittently.",
        category: "HVAC",
        priority: "HIGH",
        status: "IN_PROGRESS",
        estimatedCost: 3500,
        actualCost: 0,
        createdAt: "2026-12-04T08:15:00.000Z",
        updatedAt: "2026-12-05T14:20:00.000Z",
      },
      {
        id: "mnt-2",
        unitId: "unit-401",
        reporterId: "usr-owner-1",
        assignedTo: "usr-facility-1",
        title: "Bathroom Waterproofing & Grout Resealing",
        description: "Unit K-305 scheduled preventative resealing prior to listing publication.",
        category: "PLUMBING",
        priority: "MEDIUM",
        status: "ASSIGNED",
        estimatedCost: 11500,
        actualCost: 0,
        createdAt: "2026-12-03T10:00:00.000Z",
        updatedAt: "2026-12-03T11:30:00.000Z",
      },
    ],
    documents: [
      {
        id: "doc-1",
        ownerUserId: "usr-tenant-1",
        unitId: "unit-101",
        leaseId: "lease-1",
        docType: "LEASE_AGREEMENT",
        title: "Executed Lease Agreement — Unit A-101 (2026–2027)",
        storageKey: "leases/lease-1/signed_contract_sandbox.pdf",
        mimeType: "application/pdf",
        visibility: "LEASE_PARTIES",
        createdAt: "2026-10-01T09:05:00.000Z",
      },
      {
        id: "doc-2",
        ownerUserId: "usr-owner-1",
        unitId: "unit-101",
        docType: "INSPECTION_REPORT",
        title: "Owner Title & Structural Audit — Emerald Heights",
        storageKey: "owners/prop-1/title_audit_private.pdf",
        mimeType: "application/pdf",
        visibility: "OWNER_ONLY",
        createdAt: "2026-09-10T10:00:00.000Z",
      },
    ],
    payments: [
      {
        id: "pay-1",
        rentScheduleId: "rent-1",
        leaseId: "lease-1",
        payerId: "usr-tenant-1",
        amount: 46000,
        currency: "INR",
        paymentType: "RENT",
        providerRef: "sandbox_pay_20261004_01",
        idempotencyKey: "idem-rent-1-2026-10",
        status: "SUCCEEDED",
        createdAt: "2026-10-04T10:15:00.000Z",
      },
      {
        id: "pay-2",
        rentScheduleId: "rent-2",
        leaseId: "lease-1",
        payerId: "usr-tenant-1",
        amount: 46000,
        currency: "INR",
        paymentType: "RENT",
        providerRef: "sandbox_pay_20261104_02",
        idempotencyKey: "idem-rent-2-2026-11",
        status: "SUCCEEDED",
        createdAt: "2026-11-04T09:42:00.000Z",
      },
    ],
    auditLogs: [
      {
        id: "aud-1",
        actorId: "usr-owner-1",
        entityType: "lease",
        entityId: "lease-1",
        action: "LEASE_ACTIVATED",
        details: { unitId: "unit-101", startDate: "2026-10-01", endDate: "2027-09-30" },
        requestId: "req-seed-001",
        createdAt: "2026-10-01T09:00:00.000Z",
      },
    ],
    notifications: [
      {
        id: "ntf-1",
        recipientId: "usr-tenant-1",
        channel: "EMAIL_SANDBOX",
        subject: "December Rent Reminder — Unit A-101",
        body: "Rent schedule for 2026-12 (INR 46,000) is past due date 2026-12-05.",
        createdAt: "2026-12-06T08:00:00.000Z",
      },
    ],
  };
}

let memoryStore: PropertySphereDatabase | null = null;

export function getStore(): PropertySphereDatabase {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw) as PropertySphereDatabase;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.leases)) {
        memoryStore = parsed;
        return memoryStore;
      }
    }
  } catch {
    // Fall back cleanly to fresh seed
  }
  memoryStore = createInitialSeed();
  persistStore(memoryStore);
  return memoryStore;
}

export function persistStore(db: PropertySphereDatabase): void {
  memoryStore = db;
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(db), "utf-8");
  } catch {
    // Non-fatal in read-only edge cases; in-memory store stays authoritative for warm worker
  }
}

export function resetStore(): PropertySphereDatabase {
  memoryStore = createInitialSeed();
  persistStore(memoryStore);
  return memoryStore;
}
