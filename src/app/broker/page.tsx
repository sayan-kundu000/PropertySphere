"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CheckCircle2, ClipboardCheck, MessageSquare } from "lucide-react";
import { useAuth } from "@/components/Providers";
import type { Inquiry, RentalApplication, SiteVisit } from "@/lib/propertysphere/types";

export default function BrokerCrmPage() {
  const { apiFetch } = useAuth();
  const qc = useQueryClient();
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const inquiriesQ = useQuery({
    queryKey: ["broker-inquiries"],
    queryFn: () => apiFetch<{ items: Inquiry[] }>("/inquiries"),
  });
  const visitsQ = useQuery({
    queryKey: ["broker-visits"],
    queryFn: () => apiFetch<{ items: SiteVisit[] }>("/visits"),
  });
  const appsQ = useQuery({
    queryKey: ["broker-apps"],
    queryFn: () => apiFetch<{ items: RentalApplication[] }>("/applications"),
  });

  async function confirmVisit(visitId: string) {
    setNotice(null);
    try {
      await apiFetch(`/visits/${visitId}/confirm`, { method: "PATCH" });
      setNotice({ ok: true, text: `Site visit ${visitId} confirmed.` });
      qc.invalidateQueries();
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message });
    }
  }

  async function reviewApp(appId: string, status: "APPROVED" | "REJECTED") {
    setNotice(null);
    try {
      await apiFetch(`/applications/${appId}/review`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          reviewNotes: `Reviewed via Broker CRM (${status})`,
        }),
      });
      setNotice({ ok: true, text: `Application ${appId} marked as ${status}.` });
      qc.invalidateQueries();
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Broker CRM & Application Verification</h1>
        <p className="text-sm text-slate-500">
          Manage tenant inquiries, confirm physical walkthroughs, and approve verified applications.
        </p>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-sm font-medium ${
            notice.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <MessageSquare className="h-4 w-4 text-emerald-600" /> Prospective Inquiries
          </h2>
          <div className="mt-3 space-y-3">
            {(inquiriesQ.data?.items || []).map((inq) => (
              <div key={inq.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                <div className="flex justify-between font-bold text-slate-800">
                  <span>{inq.listingId}</span>
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">{inq.status}</span>
                </div>
                <p className="mt-1 text-slate-600">{inq.message}</p>
                <p className="mt-1 text-slate-400">Move-in: {inq.preferredMoveIn}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <CalendarCheck className="h-4 w-4 text-emerald-600" /> Site Visit Schedule
          </h2>
          <div className="mt-3 space-y-3">
            {(visitsQ.data?.items || []).map((v) => (
              <div key={v.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                <div className="flex justify-between font-bold text-slate-800">
                  <span>Listing {v.listingId}</span>
                  <span>{v.status}</span>
                </div>
                <p className="mt-1 text-slate-500">Scheduled: {v.scheduledAt}</p>
                <p className="mt-1 text-slate-600">{v.notes}</p>
                {v.status === "REQUESTED" && (
                  <button
                    type="button"
                    onClick={() => confirmVisit(v.id)}
                    className="mt-2 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Confirm Visit
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ClipboardCheck className="h-4 w-4 text-emerald-600" /> Rental Applications
          </h2>
          <div className="mt-3 space-y-3">
            {(appsQ.data?.items || []).map((app) => (
              <div key={app.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>
                    {app.id} ({app.unitId})
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5">{app.status}</span>
                </div>
                <p className="mt-1 text-slate-600">
                  {app.employmentStatus} · Income: INR {app.monthlyIncome.toLocaleString()}/mo
                </p>
                <p className="text-slate-500">
                  Start: {app.desiredStartDate} ({app.desiredMonths} mo)
                </p>
                {["SUBMITTED", "UNDER_REVIEW"].includes(app.status) && (
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => reviewApp(app.id, "APPROVED")}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white hover:bg-emerald-700"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => reviewApp(app.id, "REJECTED")}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
