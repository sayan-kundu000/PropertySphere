"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, FileCheck2, IndianRupee, Plus, TrendingUp } from "lucide-react";
import { useAuth } from "@/components/Providers";
import type { Deposit, Lease, Property, RentalApplication, Unit } from "@/lib/propertysphere/types";

export default function OwnerPortalPage() {
  const { apiFetch } = useAuth();
  const qc = useQueryClient();

  const [propName, setPropName] = useState("");
  const [propCity, setPropCity] = useState("Bengaluru");
  const [propAddress, setPropAddress] = useState("");
  const [propValue, setPropValue] = useState("15000000");
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const summaryQ = useQuery({
    queryKey: ["owner-summary"],
    queryFn: () =>
      apiFetch<{
        summary: {
          propertyCount: number;
          totalUnits: number;
          occupiedUnits: number;
          vacantUnits: number;
          occupancyRatePct: number;
          annualizedGrossRent: number;
          grossRentalYieldPct: number;
          netRentalYieldPct: number;
          totalArrears: number;
          arrearsRatePct: number;
          totalMaintenanceCost: number;
          estimatedIncomeValuation: number;
        };
      }>("/analytics/portfolio"),
  });

  const propsQ = useQuery({
    queryKey: ["properties"],
    queryFn: () => apiFetch<{ items: Property[] }>("/properties"),
  });
  const unitsQ = useQuery({
    queryKey: ["units"],
    queryFn: () => apiFetch<{ items: Unit[] }>("/units"),
  });
  const appsQ = useQuery({
    queryKey: ["owner-apps"],
    queryFn: () => apiFetch<{ items: RentalApplication[] }>("/applications"),
  });
  const leasesQ = useQuery({
    queryKey: ["owner-leases"],
    queryFn: () => apiFetch<{ items: Lease[] }>("/leases"),
  });
  const depositsQ = useQuery({
    queryKey: ["owner-deposits"],
    queryFn: () => apiFetch<{ items: Deposit[] }>("/deposits"),
  });

  async function handleCreateProperty(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch("/properties", {
        method: "POST",
        body: JSON.stringify({
          name: propName,
          propertyType: "apartment",
          addressLine: propAddress,
          city: propCity,
          state: "Karnataka",
          postalCode: "560001",
          latitude: 12.975,
          longitude: 77.605,
          estimatedMarketValue: Number(propValue),
          amenities: ["24x7 Security", "Fiber Ready"],
        }),
      });
      setPropName("");
      setPropAddress("");
      setNotice({ ok: true, text: "New property added to portfolio." });
      qc.invalidateQueries();
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message });
    }
  }

  async function createLeaseFromApp(applicationId: string) {
    setNotice(null);
    try {
      await apiFetch("/leases", {
        method: "POST",
        body: JSON.stringify({
          applicationId,
          startDate: "2026-12-20",
          endDate: "2027-12-19",
        }),
      });
      setNotice({ ok: true, text: "Lease draft created and unit marked RESERVED pending e-signature." });
      qc.invalidateQueries();
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message });
    }
  }

  async function activateLeaseAction(leaseId: string) {
    setNotice(null);
    try {
      await apiFetch(`/leases/${leaseId}/activate`, { method: "POST" });
      setNotice({ ok: true, text: `Lease ${leaseId} activated with rent schedules and escrow deposit!` });
      qc.invalidateQueries();
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message });
    }
  }

  const s = summaryQ.data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Owner Portfolio & Lease Governance</h1>
          <p className="text-sm text-slate-500">
            Financial yield analytics, property & unit inventory, lease activation gates, and escrow deposits.
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-sm font-medium ${
            notice.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Analytics KPI Strip */}
      {s && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Occupancy Rate</span>
              <Building2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{s.occupancyRatePct}%</p>
            <p className="text-xs text-slate-500">
              {s.occupiedUnits} occupied / {s.totalUnits} total units
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Gross / Net Rental Yield</span>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-emerald-700">
              {s.grossRentalYieldPct}% <span className="text-sm font-semibold text-slate-500">({s.netRentalYieldPct}% net)</span>
            </p>
            <p className="text-xs text-slate-500">Annualized Rent: INR {s.annualizedGrossRent.toLocaleString()}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Rent Arrears</span>
              <IndianRupee className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-amber-700">INR {s.totalArrears.toLocaleString()}</p>
            <p className="text-xs text-slate-500">Arrears Ratio: {s.arrearsRatePct}% of billed rent</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Income Cap Valuation</span>
              <FileCheck2 className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              INR {(s.estimatedIncomeValuation / 10000000).toFixed(2)} Cr
            </p>
            <p className="text-xs text-slate-500">Maint. Cost: INR {s.totalMaintenanceCost.toLocaleString()}</p>
          </div>
        </section>
      )}

      {/* Properties & Units + Add Property */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Portfolio Properties & Units</h2>
            <div className="mt-3 space-y-3">
              {(propsQ.data?.items || []).map((prop) => {
                const pUnits = (unitsQ.data?.items || []).filter((u) => u.propertyId === prop.id);
                return (
                  <div key={prop.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900">{prop.name}</h3>
                        <p className="text-xs text-slate-500">
                          {prop.addressLine}, {prop.city} — Value INR {prop.estimatedMarketValue.toLocaleString()}
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {pUnits.length} Units
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {pUnits.map((u) => (
                        <span
                          key={u.id}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            u.status === "OCCUPIED"
                              ? "bg-emerald-100 text-emerald-800"
                              : u.status === "VACANT"
                              ? "bg-sky-100 text-sky-800"
                              : u.status === "RESERVED"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {u.unitNumber} · {u.status} · INR {u.monthlyRent.toLocaleString()}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Leases & Activation Gate */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Lease Lifecycle & Activation Controls</h2>
            <div className="mt-3 space-y-3">
              {(appsQ.data?.items || [])
                .filter((a) => a.status === "APPROVED" && !(leasesQ.data?.items || []).some((l) => l.applicationId === a.id))
                .map((app) => (
                  <div key={app.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-3">
                    <div className="text-xs">
                      <p className="font-bold text-amber-900">Approved Application Ready for Lease: {app.id}</p>
                      <p className="text-amber-700">Unit {app.unitId} · Applicant {app.applicantId}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => createLeaseFromApp(app.id)}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                    >
                      Draft Lease Contract
                    </button>
                  </div>
                ))}

              {(leasesQ.data?.items || []).map((lease) => (
                <div key={lease.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                  <div className="text-xs">
                    <p className="font-bold text-slate-900">
                      {lease.id} · Unit {lease.unitId} ({lease.startDate} → {lease.endDate})
                    </p>
                    <p className="text-slate-500">
                      Status: <strong>{lease.status}</strong> · E-Sign: <strong>{lease.esignStatus}</strong> · Rent: INR{" "}
                      {lease.monthlyRent.toLocaleString()}
                    </p>
                  </div>
                  {lease.status !== "ACTIVE" && (
                    <button
                      type="button"
                      onClick={() => activateLeaseAction(lease.id)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Activate Lease
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Add Property + Deposits */}
        <div className="space-y-4">
          <form onSubmit={handleCreateProperty} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
              <Plus className="h-4 w-4 text-emerald-600" /> Add Portfolio Property
            </h2>
            <input
              type="text"
              required
              placeholder="Property Name"
              value={propName}
              onChange={(e) => setPropName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Street Address"
              value={propAddress}
              onChange={(e) => setPropAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="City"
                value={propCity}
                onChange={(e) => setPropCity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <input
                type="number"
                required
                placeholder="Market Value"
                value={propValue}
                onChange={(e) => setPropValue(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              Create Property (Owner Only)
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Security Deposit Escrow</h2>
            <div className="mt-3 space-y-2">
              {(depositsQ.data?.items || []).map((dep) => (
                <div key={dep.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                  <p className="font-bold text-slate-900">
                    Lease {dep.leaseId} · INR {dep.amountHeld.toLocaleString()}
                  </p>
                  <p className="text-slate-600">Status: {dep.status}</p>
                  <p className="text-slate-500">{dep.notes}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
