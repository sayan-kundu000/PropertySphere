"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Play, RotateCcw, ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/Providers";
import type { AuditLog } from "@/lib/propertysphere/types";

interface SimulationResult {
  name: string;
  passed: boolean;
  detail: string;
}

export default function AdminIncidentsPage() {
  const { apiFetch, switchDemoRole } = useAuth();
  const qc = useQueryClient();
  const [results, setResults] = useState<SimulationResult[]>([]);
  const [running, setRunning] = useState(false);

  const metricsQ = useQuery({
    queryKey: ["admin-metrics"],
    queryFn: () => apiFetch<Record<string, number>>("/metrics"),
  });

  const auditQ = useQuery({
    queryKey: ["admin-audits"],
    queryFn: () => apiFetch<{ items: AuditLog[] }>("/audit-logs"),
  });

  async function runIncidentSimulations() {
    setRunning(true);
    const out: SimulationResult[] = [];
    try {
      // 1. Cross-tenant Document Exposure check (Prospect requesting lease-1 doc-1)
      const prospectRes = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "prospect@propertysphere.dev", password: "Demo@1234" }),
      }).then((r) => r.json());

      const docProbe = await fetch("/api/v1/documents/doc-1", {
        headers: { Authorization: `Bearer ${prospectRes.accessToken}` },
      });
      out.push({
        name: "Assessment 15: Prevent Unauthorized Document Exposure",
        passed: docProbe.status === 403,
        detail: `HTTP ${docProbe.status} returned when unrelated tenant requested doc-1`,
      });

      // 2. Duplicate Active Application Prevention
      const dupApp = await fetch("/api/v1/applications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${prospectRes.accessToken}`,
        },
        body: JSON.stringify({
          listingId: "lst-1",
          monthlyIncome: 240000,
          employmentStatus: "Architect",
          desiredStartDate: "2026-12-15",
          desiredMonths: 12,
        }),
      });
      out.push({
        name: "Assessment 15: Reject Duplicate Active Application",
        passed: dupApp.status === 409,
        detail: `HTTP ${dupApp.status} blocked duplicate application on unit-102`,
      });

      // 3. Unapproved Application / Unsigned Lease Gate
      const ownerRes = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "owner@propertysphere.dev", password: "Demo@1234" }),
      }).then((r) => r.json());

      const unapprovedLease = await fetch("/api/v1/leases", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerRes.accessToken}`,
        },
        body: JSON.stringify({
          applicationId: "app-2",
          startDate: "2026-12-20",
          endDate: "2027-12-19",
        }),
      });
      out.push({
        name: "Capstone Guard: Block Tenancy Before Application Approval",
        passed: unapprovedLease.status === 400,
        detail: `HTTP ${unapprovedLease.status} blocked unapproved application from becoming a lease`,
      });

      // 4. Overlapping Active Lease Prevention (unit-101 already active 2026-10-01 to 2027-09-30)
      const overlapLease = await fetch("/api/v1/leases", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ownerRes.accessToken}`,
        },
        body: JSON.stringify({
          applicationId: "app-1",
          startDate: "2027-02-01",
          endDate: "2027-11-30",
        }),
      });
      out.push({
        name: "Capstone Guard: Reject Overlapping Active Leases on Same Unit",
        passed: overlapLease.status === 409,
        detail: `HTTP ${overlapLease.status} blocked overlapping tenancy on unit-101`,
      });

      // 5. Idempotent Rent Payment Replay
      const tenantRes = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "tenant@propertysphere.dev", password: "Demo@1234" }),
      }).then((r) => r.json());

      const idemKey = `sim-${Date.now()}`;
      await fetch("/api/v1/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${tenantRes.accessToken}` },
        body: JSON.stringify({ rentScheduleId: "rent-4", amount: 1000, idempotencyKey: idemKey }),
      });
      const replay = await fetch("/api/v1/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${tenantRes.accessToken}` },
        body: JSON.stringify({ rentScheduleId: "rent-4", amount: 1000, idempotencyKey: idemKey }),
      });
      const replayJson = await replay.json();
      out.push({
        name: "Assessment 15: Prevent Double-Charge Rent Mismatch via Idempotency",
        passed: replay.status === 200 && replayJson.idempotentReplay === true,
        detail: `HTTP ${replay.status} idempotentReplay=${String(replayJson.idempotentReplay)}`,
      });
      setResults(out);
    } finally {
      setRunning(false);
    }
  }

  async function resetDemo() {
    await switchDemoRole("admin");
    await apiFetch("/demo/reset", { method: "POST" });
    setResults([]);
    qc.invalidateQueries();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Operations & Incident Simulation Lab</h1>
          <p className="text-sm text-slate-500">
            Verify Assessment 15 incident controls, runtime metrics, and immutable audit history.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={running}
            onClick={runIncidentSimulations}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <Play className="h-3.5 w-3.5" /> {running ? "Running..." : "Run 5 Incident Checks"}
          </button>
          <button
            type="button"
            onClick={resetDemo}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Seed Data
          </button>
        </div>
      </div>

      {results.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ShieldAlert className="h-4 w-4 text-emerald-600" /> Verification Matrix Results
          </h2>
          <div className="mt-3 space-y-2">
            {results.map((r) => (
              <div
                key={r.name}
                className={`flex items-center justify-between rounded-xl p-3 text-xs ${
                  r.passed ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900"
                }`}
              >
                <span className="font-bold">{r.name}</span>
                <span>
                  {r.passed ? "PASS" : "FAIL"} — {r.detail}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Activity className="h-4 w-4 text-emerald-600" /> Live Telemetry Metrics
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {Object.entries(metricsQ.data || {}).map(([k, v]) => (
              <div key={k} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="font-medium text-slate-600">{k}</span>
                <span className="font-bold text-slate-900">{v}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Recent Audit Trail</h2>
          <div className="mt-3 max-h-80 space-y-2 overflow-y-auto text-xs">
            {(auditQ.data?.items || []).map((a) => (
              <div key={a.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                <div>
                  <span className="font-bold text-slate-900">{a.action}</span>{" "}
                  <span className="text-slate-500">
                    ({a.entityType}:{a.entityId})
                  </span>
                </div>
                <span className="text-slate-400">{a.createdAt}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
