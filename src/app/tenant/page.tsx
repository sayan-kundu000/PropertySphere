"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CreditCard, FileLock2, PenTool, Wrench } from "lucide-react";
import { useAuth } from "@/components/Providers";
import type { DocumentRecord, Lease, RentSchedule } from "@/lib/propertysphere/types";

export default function TenantPortalPage() {
  const { user, apiFetch } = useAuth();
  const qc = useQueryClient();

  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [maintTitle, setMaintTitle] = useState("");
  const [maintDesc, setMaintDesc] = useState("");
  const [maintUnitId, setMaintUnitId] = useState("unit-101");

  const leasesQ = useQuery({
    queryKey: ["tenant-leases"],
    queryFn: () => apiFetch<{ items: Lease[] }>("/leases"),
  });
  const rentsQ = useQuery({
    queryKey: ["tenant-rents"],
    queryFn: () => apiFetch<{ items: RentSchedule[] }>("/rent-schedules"),
  });
  const docsQ = useQuery({
    queryKey: ["tenant-docs"],
    queryFn: () => apiFetch<{ items: DocumentRecord[] }>("/documents"),
  });

  async function signSandbox(leaseId: string) {
    setNotice(null);
    try {
      await apiFetch(`/leases/${leaseId}/sign`, { method: "POST" });
      setNotice({
        ok: true,
        text: "Sandbox e-signature recorded (non-legally-binding test environment). Owner can now activate lease.",
      });
      qc.invalidateQueries();
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message });
    }
  }

  async function payRent(schedule: RentSchedule) {
    setNotice(null);
    const remaining = Math.max(schedule.amountDue - schedule.amountPaid, 0);
    if (remaining <= 0) return;
    try {
      const res = await apiFetch<{ idempotentReplay: boolean; payment: { id: string } }>("/payments", {
        method: "POST",
        body: JSON.stringify({
          rentScheduleId: schedule.id,
          amount: remaining,
          idempotencyKey: `ui-pay-${schedule.id}-${schedule.periodMonth}`,
        }),
      });
      setNotice({
        ok: true,
        text: res.idempotentReplay
          ? `Idempotent replay prevented double payment (${res.payment.id}).`
          : `Rent payment succeeded via Sandbox (${res.payment.id}) & receipt added to Documents.`,
      });
      qc.invalidateQueries();
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message });
    }
  }

  async function submitMaintenance(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch("/maintenance", {
        method: "POST",
        body: JSON.stringify({
          unitId: maintUnitId,
          title: maintTitle,
          description: maintDesc,
          category: "GENERAL",
          priority: "MEDIUM",
          estimatedCost: 1500,
        }),
      });
      setMaintTitle("");
      setMaintDesc("");
      setNotice({ ok: true, text: "Maintenance request routed to Facility Manager queue." });
      qc.invalidateQueries();
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tenant Lifecycle, Rent & Document Vault</h1>
        <p className="text-sm text-slate-500">
          Signed in as <strong>{user?.fullName}</strong> ({user?.role}). Complete sandbox e-signatures, pay monthly rent
          with idempotency protection, and access your lease-scoped documents.
        </p>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-sm font-medium ${
            notice.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <PenTool className="h-4 w-4 text-emerald-600" /> Leases & E-Signature Sandbox
          </h2>
          <div className="mt-3 space-y-3">
            {(leasesQ.data?.items || []).length === 0 ? (
              <p className="text-xs text-slate-500">
                No leases visible for current persona. Switch to Active Tenant or Owner to inspect seeded leases.
              </p>
            ) : (
              (leasesQ.data?.items || []).map((l) => (
                <div key={l.id} className="rounded-xl border border-slate-200 p-4 text-xs">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>
                      {l.id} · Unit {l.unitId}
                    </span>
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-800">{l.status}</span>
                  </div>
                  <p className="mt-1 text-slate-600">
                    Term: {l.startDate} to {l.endDate} · Monthly Rent: INR {l.monthlyRent.toLocaleString()}
                  </p>
                  <p className="mt-1 text-slate-500">
                    Envelope: {l.esignEnvelopeId} · Signature Status: <strong>{l.esignStatus}</strong>
                  </p>
                  {l.esignStatus === "PENDING" && (
                    <button
                      type="button"
                      onClick={() => signSandbox(l.id)}
                      className="mt-2 rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-700"
                    >
                      Sign Contract (E-Sign Sandbox)
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <CreditCard className="h-4 w-4 text-emerald-600" /> Rent Schedule & Idempotent Payment Sandbox
          </h2>
          <div className="mt-3 space-y-2.5">
            {(rentsQ.data?.items || []).map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                <div>
                  <p className="font-bold text-slate-900">
                    {r.periodMonth} · Due {r.dueDate}
                  </p>
                  <p className="text-slate-600">
                    Due: INR {r.amountDue.toLocaleString()} · Paid: INR {r.amountPaid.toLocaleString()} ·{" "}
                    <strong className={r.status === "OVERDUE" ? "text-rose-600" : "text-emerald-700"}>{r.status}</strong>
                  </p>
                </div>
                {r.status !== "PAID" && (
                  <button
                    type="button"
                    onClick={() => payRent(r)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                  >
                    Pay Sandbox Rent
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Wrench className="h-4 w-4 text-emerald-600" /> Submit Maintenance Ticket
          </h2>
          <form onSubmit={submitMaintenance} className="mt-3 space-y-3">
            <input
              type="text"
              required
              placeholder="Unit ID (e.g. unit-101)"
              value={maintUnitId}
              onChange={(e) => setMaintUnitId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Issue summary (e.g. Kitchen sink faucet leak)"
              value={maintTitle}
              onChange={(e) => setMaintTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <textarea
              rows={2}
              required
              placeholder="Detailed issue description"
              value={maintDesc}
              onChange={(e) => setMaintDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              Submit Work Order
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <FileLock2 className="h-4 w-4 text-emerald-600" /> RBAC-Protected Document Vault
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Strictly filtered by server-side ownership & lease participation (zero cross-tenant exposure).
          </p>
          <div className="mt-3 space-y-2">
            {(docsQ.data?.items || []).map((doc) => (
              <div key={doc.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                <p className="font-bold text-slate-900">{doc.title}</p>
                <p className="text-slate-500">
                  {doc.docType} · Visibility: {doc.visibility} · Key: <code>{doc.storageKey}</code>
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
