"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Wrench } from "lucide-react";
import { useAuth } from "@/components/Providers";
import type { MaintenanceRequest } from "@/lib/propertysphere/types";

export default function FacilityBoardPage() {
  const { apiFetch } = useAuth();
  const qc = useQueryClient();
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const maintQ = useQuery({
    queryKey: ["facility-tickets"],
    queryFn: () => apiFetch<{ items: MaintenanceRequest[] }>("/maintenance"),
  });

  async function advanceTicket(ticket: MaintenanceRequest, nextStatus: MaintenanceRequest["status"]) {
    setNotice(null);
    try {
      await apiFetch(`/maintenance/${ticket.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: nextStatus,
          actualCost: nextStatus === "RESOLVED" ? ticket.estimatedCost || 2800 : ticket.actualCost,
        }),
      });
      setNotice({ ok: true, text: `Ticket ${ticket.id} transitioned to ${nextStatus}.` });
      qc.invalidateQueries();
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Facility Manager Work Order Board</h1>
        <p className="text-sm text-slate-500">
          Assign technicians, advance maintenance SLAs, and capture repair expenditures feeding portfolio yield metrics.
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

      <div className="grid gap-4 md:grid-cols-2">
        {(maintQ.data?.items || []).map((t) => (
          <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    {t.priority}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    {t.category}
                  </span>
                </div>
                <h2 className="mt-2 flex items-center gap-1.5 text-base font-bold text-slate-900">
                  <Wrench className="h-4 w-4 text-emerald-600" />
                  {t.title}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Unit {t.unitId} · Status: <strong>{t.status}</strong> · Est. INR {t.estimatedCost.toLocaleString()} ·
                  Actual INR {t.actualCost.toLocaleString()}
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-600">{t.description}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {t.status !== "IN_PROGRESS" && t.status !== "RESOLVED" && (
                <button
                  type="button"
                  onClick={() => advanceTicket(t, "IN_PROGRESS")}
                  className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
                >
                  Start Repair
                </button>
              )}
              {t.status !== "RESOLVED" && t.status !== "CLOSED" && (
                <button
                  type="button"
                  onClick={() => advanceTicket(t, "RESOLVED")}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Mark Resolved & Log Cost
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
