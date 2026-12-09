export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "PropertySphere Core REST API",
    version: "1.0.0",
    description:
      "Property Listings, Rental Lifecycle & Facility Management Platform API covering Auth, Properties, Units, Listings, Geospatial Search, Inquiries, Visits, Applications, Leases, Rent, Deposits, Maintenance, Documents, Payments & Webhooks.",
  },
  servers: [
    { url: "http://localhost:3000/api/v1", description: "Next.js Unified Gateway (Local)" },
    { url: "http://localhost:4000/api/v1", description: "Express Core Backend (Local / Docker)" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
  },
  paths: {
    "/health": {
      get: { summary: "Service liveness check", responses: { "200": { description: "Healthy" } } },
    },
    "/auth/login": {
      post: {
        summary: "Authenticate with email and password to receive JWT access + refresh tokens",
        responses: { "200": { description: "Authenticated" }, "401": { description: "Invalid credentials" } },
      },
    },
    "/auth/register": {
      post: { summary: "Register a new user account", responses: { "201": { description: "Created" } } },
    },
    "/auth/refresh": {
      post: { summary: "Rotate refresh token and issue new access token", responses: { "200": { description: "Refreshed" } } },
    },
    "/auth/logout": {
      post: { summary: "Revoke current session token", responses: { "200": { description: "Revoked" } } },
    },
    "/properties": {
      get: { summary: "List portfolio properties", responses: { "200": { description: "Array of properties" } } },
      post: {
        summary: "Create property (property_owner or admin)",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Property created" }, "403": { description: "Forbidden" } },
      },
    },
    "/units": {
      get: { summary: "List units across properties", responses: { "200": { description: "Array of units" } } },
      post: {
        summary: "Create unit inside owned property",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Unit created" }, "409": { description: "Duplicate unit number" } },
      },
    },
    "/listings": {
      get: { summary: "Search active listings with geospatial distance & filter params", responses: { "200": { description: "Matched listings" } } },
      post: { summary: "Publish listing for unit", security: [{ bearerAuth: [] }], responses: { "201": { description: "Created" } } },
    },
    "/inquiries": {
      get: { summary: "List role-scoped inquiries", security: [{ bearerAuth: [] }], responses: { "200": { description: "OK" } } },
      post: { summary: "Submit inquiry on active listing", security: [{ bearerAuth: [] }], responses: { "201": { description: "Created" } } },
    },
    "/visits": {
      get: { summary: "List scheduled site visits", security: [{ bearerAuth: [] }], responses: { "200": { description: "OK" } } },
      post: { summary: "Book site visit", security: [{ bearerAuth: [] }], responses: { "201": { description: "Created" } } },
    },
    "/applications": {
      get: { summary: "List rental applications", security: [{ bearerAuth: [] }], responses: { "200": { description: "OK" } } },
      post: {
        summary: "Submit rental application (enforces zero duplicate active application per unit)",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Submitted" }, "409": { description: "Duplicate active application" } },
      },
    },
    "/applications/{id}/review": {
      patch: { summary: "Approve or reject rental application", security: [{ bearerAuth: [] }], responses: { "200": { description: "Updated" } } },
    },
    "/leases": {
      get: { summary: "List leases scoped to role", security: [{ bearerAuth: [] }], responses: { "200": { description: "OK" } } },
      post: {
        summary: "Create lease draft from APPROVED application (checks overlapping active leases)",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Draft created" }, "400": { description: "Application not approved" }, "409": { description: "Overlapping active lease" } },
      },
    },
    "/leases/{id}/sign": {
      post: { summary: "Complete non-binding e-signature sandbox step", security: [{ bearerAuth: [] }], responses: { "200": { description: "Signed in sandbox" } } },
    },
    "/leases/{id}/activate": {
      post: {
        summary: "Activate lease (requires APPROVED application, SIGNED_SANDBOX contract, and zero date overlap)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Lease activated" }, "409": { description: "Overlapping active lease" } },
      },
    },
    "/rent-schedules": {
      get: { summary: "List rent schedules", security: [{ bearerAuth: [] }], responses: { "200": { description: "OK" } } },
    },
    "/payments": {
      get: { summary: "List payment ledger", security: [{ bearerAuth: [] }], responses: { "200": { description: "OK" } } },
      post: {
        summary: "Execute idempotent sandbox rent payment",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Payment recorded" }, "200": { description: "Idempotent replay" } },
      },
    },
    "/deposits": {
      get: { summary: "List security deposits", security: [{ bearerAuth: [] }], responses: { "200": { description: "OK" } } },
    },
    "/maintenance": {
      get: { summary: "List maintenance requests", security: [{ bearerAuth: [] }], responses: { "200": { description: "OK" } } },
      post: { summary: "Submit maintenance ticket", security: [{ bearerAuth: [] }], responses: { "201": { description: "Created" } } },
    },
    "/maintenance/{id}": {
      patch: { summary: "Assign or update maintenance work order", security: [{ bearerAuth: [] }], responses: { "200": { description: "Updated" } } },
    },
    "/documents": {
      get: { summary: "List documents strictly filtered by RBAC & lease ownership", security: [{ bearerAuth: [] }], responses: { "200": { description: "Authorized documents" } } },
    },
    "/documents/{id}": {
      get: { summary: "Fetch document metadata with ownership guard", security: [{ bearerAuth: [] }], responses: { "200": { description: "OK" }, "403": { description: "Document access denied" } } },
    },
    "/analytics/portfolio": {
      get: { summary: "Portfolio occupancy, yield, arrears, maintenance cost & valuation metrics", responses: { "200": { description: "Analytics report" } } },
    },
  },
};
