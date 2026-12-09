import { z } from "zod";

export const ROLES = [
  "property_owner",
  "broker",
  "prospective_tenant",
  "active_tenant",
  "facility_manager",
  "admin",
] as const;

export type UserRole = (typeof ROLES)[number];

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: UserRole;
  phone: string;
  isActive: boolean;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone: string;
}

export interface Property {
  id: string;
  ownerId: string;
  brokerId: string;
  facilityManagerId: string;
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
  createdAt: string;
}

export type UnitStatus = "VACANT" | "RESERVED" | "OCCUPIED" | "MAINTENANCE";

export interface Unit {
  id: string;
  propertyId: string;
  unitNumber: string;
  floorNumber: number;
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  monthlyRent: number;
  securityDepositAmount: number;
  status: UnitStatus;
}

export interface Listing {
  id: string;
  unitId: string;
  brokerId: string;
  title: string;
  description: string;
  askingRent: number;
  availableFrom: string;
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "LEASED";
  furnishedStatus: "UNFURNISHED" | "SEMI_FURNISHED" | "FULLY_FURNISHED";
  createdAt: string;
}

export interface Inquiry {
  id: string;
  listingId: string;
  tenantId: string;
  brokerId: string;
  message: string;
  preferredMoveIn: string;
  status: "NEW" | "CONTACTED" | "QUALIFIED" | "CLOSED";
  createdAt: string;
}

export interface SiteVisit {
  id: string;
  listingId: string;
  tenantId: string;
  brokerId: string;
  scheduledAt: string;
  status: "REQUESTED" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  notes: string;
  createdAt: string;
}

export interface RentalApplication {
  id: string;
  listingId: string;
  unitId: string;
  applicantId: string;
  monthlyIncome: number;
  employmentStatus: string;
  desiredStartDate: string;
  desiredMonths: number;
  status: "SUBMITTED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "WITHDRAWN";
  reviewerId?: string;
  reviewNotes?: string;
  createdAt: string;
}

export interface Lease {
  id: string;
  unitId: string;
  applicationId: string;
  tenantId: string;
  ownerId: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  securityDeposit: number;
  esignStatus: "PENDING" | "SIGNED_SANDBOX" | "DECLINED";
  esignEnvelopeId: string;
  status: "DRAFT" | "PENDING_SIGNATURE" | "ACTIVE" | "RENEWED" | "TERMINATED" | "EXPIRED";
  activatedAt?: string;
  createdAt: string;
}

export interface RentSchedule {
  id: string;
  leaseId: string;
  periodMonth: string;
  dueDate: string;
  amountDue: number;
  amountPaid: number;
  status: "PENDING" | "PARTIAL" | "PAID" | "OVERDUE";
  paidAt?: string;
}

export interface Deposit {
  id: string;
  leaseId: string;
  tenantId: string;
  amountHeld: number;
  deductions: number;
  refundedAmount: number;
  status: "HELD" | "PARTIAL_REFUND" | "REFUNDED" | "FORFEITED";
  notes: string;
  updatedAt: string;
}

export interface MaintenanceRequest {
  id: string;
  unitId: string;
  leaseId?: string;
  reporterId: string;
  assignedTo?: string;
  title: string;
  description: string;
  category: "PLUMBING" | "ELECTRICAL" | "HVAC" | "APPLIANCE" | "STRUCTURAL" | "GENERAL";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  estimatedCost: number;
  actualCost: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  ownerUserId: string;
  unitId: string;
  leaseId?: string;
  docType: "LEASE_AGREEMENT" | "ID_VERIFICATION" | "INSPECTION_REPORT" | "PAYMENT_RECEIPT";
  title: string;
  storageKey: string;
  mimeType: string;
  visibility: "OWNER_ONLY" | "LEASE_PARTIES" | "ADMIN_ONLY";
  createdAt: string;
}

export interface Payment {
  id: string;
  rentScheduleId?: string;
  leaseId: string;
  payerId: string;
  amount: number;
  currency: string;
  paymentType: "RENT" | "DEPOSIT" | "MAINTENANCE_FEE";
  providerRef: string;
  idempotencyKey: string;
  status: "PENDING" | "SUCCEEDED" | "FAILED" | "REFUNDED";
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  entityType: string;
  entityId: string;
  action: string;
  details: Record<string, unknown>;
  requestId: string;
  createdAt: string;
}

export interface NotificationEvent {
  id: string;
  recipientId: string;
  channel: "EMAIL_SANDBOX" | "SMS_SANDBOX" | "IN_APP";
  subject: string;
  body: string;
  createdAt: string;
}

export interface PropertySphereDatabase {
  users: User[];
  revokedTokens: string[];
  properties: Property[];
  units: Unit[];
  listings: Listing[];
  inquiries: Inquiry[];
  visits: SiteVisit[];
  applications: RentalApplication[];
  leases: Lease[];
  rentSchedules: RentSchedule[];
  deposits: Deposit[];
  maintenanceRequests: MaintenanceRequest[];
  documents: DocumentRecord[];
  payments: Payment[];
  auditLogs: AuditLog[];
  notifications: NotificationEvent[];
}

// ---------- Validation Schemas ----------

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(100),
  fullName: z.string().min(2).max(120),
  role: z.enum(ROLES),
  phone: z.string().min(6).max(24).optional().default("+91-9800000099"),
});

export const createPropertySchema = z.object({
  name: z.string().min(3).max(160),
  propertyType: z.enum(["apartment", "villa", "commercial", "studio", "townhouse"]),
  addressLine: z.string().min(5).max(200),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  postalCode: z.string().min(4).max(16),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  estimatedMarketValue: z.number().positive(),
  amenities: z.array(z.string()).default([]),
});

export const createUnitSchema = z.object({
  propertyId: z.string().min(1),
  unitNumber: z.string().min(1).max(24),
  floorNumber: z.number().int().min(0).max(120),
  bedrooms: z.number().int().min(0).max(20),
  bathrooms: z.number().min(0.5).max(20),
  areaSqft: z.number().int().positive(),
  monthlyRent: z.number().positive(),
  securityDepositAmount: z.number().nonnegative(),
});

export const createListingSchema = z.object({
  unitId: z.string().min(1),
  title: z.string().min(5).max(180),
  description: z.string().min(10).max(2000),
  askingRent: z.number().positive(),
  availableFrom: z.string().min(8),
  furnishedStatus: z.enum(["UNFURNISHED", "SEMI_FURNISHED", "FULLY_FURNISHED"]).default("SEMI_FURNISHED"),
});

export const createInquirySchema = z.object({
  listingId: z.string().min(1),
  message: z.string().min(5).max(1000),
  preferredMoveIn: z.string().min(8),
});

export const createVisitSchema = z.object({
  listingId: z.string().min(1),
  scheduledAt: z.string().min(10),
  notes: z.string().max(400).optional().default(""),
});

export const createApplicationSchema = z.object({
  listingId: z.string().min(1),
  monthlyIncome: z.number().positive(),
  employmentStatus: z.string().min(2).max(80),
  desiredStartDate: z.string().min(8),
  desiredMonths: z.number().int().min(1).max(60),
});

export const reviewApplicationSchema = z.object({
  status: z.enum(["UNDER_REVIEW", "APPROVED", "REJECTED"]),
  reviewNotes: z.string().max(500).optional().default(""),
});

export const createLeaseSchema = z.object({
  applicationId: z.string().min(1),
  startDate: z.string().min(8),
  endDate: z.string().min(8),
});

export const payRentSchema = z.object({
  rentScheduleId: z.string().min(1),
  amount: z.number().positive(),
  idempotencyKey: z.string().min(6).max(128),
});

export const createMaintenanceSchema = z.object({
  unitId: z.string().min(1),
  title: z.string().min(4).max(160),
  description: z.string().min(8).max(1500),
  category: z.enum(["PLUMBING", "ELECTRICAL", "HVAC", "APPLIANCE", "STRUCTURAL", "GENERAL"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  estimatedCost: z.number().nonnegative().optional().default(0),
});

export const updateMaintenanceSchema = z.object({
  status: z.enum(["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(),
  assignedTo: z.string().optional(),
  actualCost: z.number().nonnegative().optional(),
});

export const updateDepositSchema = z.object({
  deductions: z.number().nonnegative(),
  refundedAmount: z.number().nonnegative(),
  status: z.enum(["HELD", "PARTIAL_REFUND", "REFUNDED", "FORFEITED"]),
  notes: z.string().max(400).optional().default(""),
});

export const createDocumentSchema = z.object({
  unitId: z.string().min(1),
  leaseId: z.string().optional(),
  docType: z.enum(["LEASE_AGREEMENT", "ID_VERIFICATION", "INSPECTION_REPORT", "PAYMENT_RECEIPT"]),
  title: z.string().min(3).max(180),
  visibility: z.enum(["OWNER_ONLY", "LEASE_PARTIES", "ADMIN_ONLY"]).default("LEASE_PARTIES"),
});
