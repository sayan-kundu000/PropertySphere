"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  CheckCircle2,
  Compass,
  FileText,
  MapPin,
  MessageSquare,
  Search,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/Providers";
import type { Listing, Property, Unit } from "@/lib/propertysphere/types";

interface ListingMatch {
  listing: Listing;
  unit: Unit;
  property: Property;
  distanceKm: number | null;
}

const GEO_PRESETS = [
  { label: "All Cities (Global)", lat: "", lng: "", radius: "" },
  { label: "Bengaluru Tech Corridor (30 km)", lat: "12.9716", lng: "77.6412", radius: "30" },
  { label: "Mumbai Bandra West (25 km)", lat: "19.0607", lng: "72.8266", radius: "25" },
  { label: "Pune Koregaon Park (25 km)", lat: "18.5362", lng: "73.8940", radius: "25" },
];

export default function HomePage() {
  const { user, apiFetch } = useAuth();
  const queryClient = useQueryClient();

  const [queryText, setQueryText] = useState("");
  const [city, setCity] = useState("");
  const [maxRent, setMaxRent] = useState("");
  const [minBeds, setMinBeds] = useState("");
  const [geoPresetIdx, setGeoPresetIdx] = useState(0);
  const [selectedMatch, setSelectedMatch] = useState<ListingMatch | null>(null);
  const [actionMode, setActionMode] = useState<"inquiry" | "visit" | "apply">("apply");
  const [message, setMessage] = useState("Looking for a long-term residential lease with EV parking.");
  const [visitDate, setVisitDate] = useState("2026-12-18T11:00:00.000Z");
  const [income, setIncome] = useState("210000");
  const [employment, setEmployment] = useState("Staff Software Engineer");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const preset = GEO_PRESETS[geoPresetIdx];
  const qs = new URLSearchParams();
  if (queryText.trim()) qs.set("q", queryText.trim());
  if (city) qs.set("city", city);
  if (maxRent) qs.set("maxRent", maxRent);
  if (minBeds) qs.set("minBedrooms", minBeds);
  if (preset.lat && preset.lng && preset.radius) {
    qs.set("lat", preset.lat);
    qs.set("lng", preset.lng);
    qs.set("radiusKm", preset.radius);
  }

  const listingsQuery = useQuery({
    queryKey: ["listings", qs.toString()],
    queryFn: () => apiFetch<{ items: ListingMatch[]; total: number }>(`/listings?${qs.toString()}`),
  });

  const analyticsQuery = useQuery({
    queryKey: ["portfolio-summary-home"],
    queryFn: () =>
      apiFetch<{
        summary: {
          propertyCount: number;
          totalUnits: number;
          occupancyRatePct: number;
          grossRentalYieldPct: number;
          totalArrears: number;
        };
      }>("/analytics/portfolio"),
  });

  async function submitAction(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMatch) return;
    setFeedback(null);
    try {
      if (actionMode === "inquiry") {
        await apiFetch("/inquiries", {
          method: "POST",
          body: JSON.stringify({
            listingId: selectedMatch.listing.id,
            message,
            preferredMoveIn: "2027-01-01",
          }),
        });
        setFeedback({ ok: true, text: "Inquiry submitted to assigned Broker CRM pipeline." });
      } else if (actionMode === "visit") {
        await apiFetch("/visits", {
          method: "POST",
          body: JSON.stringify({
            listingId: selectedMatch.listing.id,
            scheduledAt: visitDate,
            notes: message,
          }),
        });
        setFeedback({ ok: true, text: "Site visit requested. Broker will confirm time slot." });
      } else {
        await apiFetch("/applications", {
          method: "POST",
          body: JSON.stringify({
            listingId: selectedMatch.listing.id,
            monthlyIncome: Number(income),
            employmentStatus: employment,
            desiredStartDate: "2027-01-01",
            desiredMonths: 12,
          }),
        });
        setFeedback({
          ok: true,
          text: "Application submitted! Note: Tenancy requires broker approval & e-signature before activation.",
        });
      }
      queryClient.invalidateQueries();
    } catch (err) {
      setFeedback({ ok: false, text: (err as Error).message });
    }
  }

  const items = listingsQuery.data?.items || [];
  const summary = analyticsQuery.data?.summary;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-900 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
              <Sparkles className="h-3.5 w-3.5" />
              Modular Next.js + Express + FastAPI + PostgreSQL Platform
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Discover Verified Homes & Manage the Complete Rental Lifecycle
            </h1>
            <p className="text-sm text-slate-300">
              Search geo-indexed properties, book visits, verify tenant applications, enforce zero overlapping leases,
              process idempotent rent schedules, and orchestrate facility work orders.
            </p>
          </div>
          {summary && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
              <div className="rounded-xl bg-white/10 p-3 backdrop-blur">
                <p className="text-[11px] uppercase tracking-wider text-slate-300">Portfolio Units</p>
                <p className="text-xl font-bold">{summary.totalUnits}</p>
              </div>
              <div className="rounded-xl bg-white/10 p-3 backdrop-blur">
                <p className="text-[11px] uppercase tracking-wider text-slate-300">Occupancy</p>
                <p className="text-xl font-bold text-emerald-300">{summary.occupancyRatePct}%</p>
              </div>
              <div className="rounded-xl bg-white/10 p-3 backdrop-blur">
                <p className="text-[11px] uppercase tracking-wider text-slate-300">Gross Yield</p>
                <p className="text-xl font-bold">{summary.grossRentalYieldPct}%</p>
              </div>
              <div className="rounded-xl bg-white/10 p-3 backdrop-blur">
                <p className="text-[11px] uppercase tracking-wider text-slate-300">Current Role</p>
                <p className="truncate text-sm font-semibold text-emerald-200">{user?.fullName || "Guest"}</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Search & Geospatial Filter Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-3 md:grid-cols-5">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Keyword / Address</label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search 3BHK, Carter Road, EV charging..."
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="">All Cities</option>
              <option value="Bengaluru">Bengaluru</option>
              <option value="Mumbai">Mumbai</option>
              <option value="Pune">Pune</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Max Monthly Rent (INR)</label>
            <input
              type="number"
              value={maxRent}
              onChange={(e) => setMaxRent(e.target.value)}
              placeholder="e.g. 65000"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Geospatial Origin & Radius</label>
            <select
              value={geoPresetIdx}
              onChange={(e) => setGeoPresetIdx(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              {GEO_PRESETS.map((p, idx) => (
                <option key={p.label} value={idx}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Showing <strong>{items.length}</strong> verified active rental listings
            {minBeds ? ` with ${minBeds}+ bedrooms` : ""}
          </span>
          <div className="flex items-center gap-2">
            <span>Min Beds:</span>
            {["", "1", "2", "3"].map((b) => (
              <button
                key={b || "any"}
                type="button"
                onClick={() => setMinBeds(b)}
                className={`rounded-md px-2 py-1 font-semibold ${
                  minBeds === b ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {b ? `${b}+` : "Any"}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Split: Listings + Geo Radar & Action Drawer */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {listingsQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading active property listings...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No active listings matched your filters. Try expanding the geospatial radius or rent budget.
            </div>
          ) : (
            items.map((match) => (
              <article
                key={match.listing.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        {match.property.propertyType.toUpperCase()}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {match.listing.furnishedStatus.replace("_", " ")}
                      </span>
                      {match.distanceKm !== null && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                          <Compass className="h-3 w-3" /> {match.distanceKm} km away
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">{match.listing.title}</h2>
                    <p className="flex items-center gap-1 text-xs font-medium text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                      {match.property.name} — {match.property.addressLine}, {match.property.city} (Unit{" "}
                      {match.unit.unitNumber})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-extrabold text-emerald-700">
                      INR {match.listing.askingRent.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Deposit: INR {match.unit.securityDepositAmount.toLocaleString()}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-sm text-slate-600">{match.listing.description}</p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap gap-2 text-xs font-medium text-slate-600">
                    <span className="rounded-md bg-slate-100 px-2 py-1">{match.unit.bedrooms} Beds</span>
                    <span className="rounded-md bg-slate-100 px-2 py-1">{match.unit.bathrooms} Baths</span>
                    <span className="rounded-md bg-slate-100 px-2 py-1">{match.unit.areaSqft} sq.ft</span>
                    <span className="rounded-md bg-slate-100 px-2 py-1">
                      Available {match.listing.availableFrom}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMatch(match);
                        setActionMode("inquiry");
                        setFeedback(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <MessageSquare className="h-3.5 w-3.5" /> Inquire
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMatch(match);
                        setActionMode("visit");
                        setFeedback(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <CalendarClock className="h-3.5 w-3.5" /> Book Visit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMatch(match);
                        setActionMode("apply");
                        setFeedback(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <FileText className="h-3.5 w-3.5" /> Apply Now
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>

        {/* Right Panel: Interactive Geo Coordinate Visualizer & Action Drawer */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Compass className="h-4 w-4 text-emerald-600" />
              Geospatial Footprint (WGS-84)
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Live Haversine coordinate distribution across active Indian metro nodes.
            </p>
            <div className="mt-3 rounded-xl bg-slate-900 p-3 text-xs text-slate-200">
              <svg viewBox="0 0 280 180" className="w-full" role="img" aria-label="Geospatial map preview">
                <rect width="280" height="180" rx="8" fill="#0f172a" />
                <circle cx="140" cy="90" r="70" fill="none" stroke="#1e293b" strokeDasharray="4 4" />
                <circle cx="140" cy="90" r="35" fill="none" stroke="#065f46" strokeDasharray="3 3" />
                {items.map((m) => {
                  const x = Math.min(255, Math.max(25, ((m.property.longitude - 72) / 7) * 230 + 25));
                  const y = Math.min(155, Math.max(25, 160 - ((m.property.latitude - 12) / 8) * 135));
                  return (
                    <g key={m.listing.id}>
                      <circle cx={x} cy={y} r="6" fill="#10b981" />
                      <text x={x + 9} y={y + 3} fill="#e2e8f0" fontSize="9">
                        {m.property.city}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">
              {selectedMatch
                ? `${actionMode === "apply" ? "Rental Application" : actionMode === "visit" ? "Schedule Visit" : "Broker Inquiry"}`
                : "Select a Listing Action"}
            </h3>
            {!selectedMatch ? (
              <p className="mt-2 text-xs text-slate-500">
                Click Inquire, Book Visit, or Apply Now on any listing card to test the live API workflow. Tip: switch
                Active Persona to Prospective Tenant in the top bar before applying!
              </p>
            ) : (
              <form onSubmit={submitAction} className="mt-3 space-y-3">
                <p className="rounded-lg bg-slate-50 p-2 text-xs font-semibold text-slate-700">
                  {selectedMatch.listing.title} ({selectedMatch.unit.unitNumber})
                </p>

                {actionMode === "apply" ? (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Monthly Income (INR)</label>
                      <input
                        type="number"
                        required
                        value={income}
                        onChange={(e) => setIncome(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Employment Status</label>
                      <input
                        type="text"
                        required
                        value={employment}
                        onChange={(e) => setEmployment(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                  </>
                ) : actionMode === "visit" ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Preferred Date/Time (ISO)</label>
                    <input
                      type="text"
                      required
                      value={visitDate}
                      onChange={(e) => setVisitDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Message to Broker</label>
                    <textarea
                      rows={3}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                )}

                {feedback && (
                  <div
                    className={`flex items-start gap-2 rounded-lg p-2.5 text-xs font-medium ${
                      feedback.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{feedback.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Submit {actionMode.toUpperCase()}
                </button>
              </form>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
