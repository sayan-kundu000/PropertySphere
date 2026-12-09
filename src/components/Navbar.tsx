"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ClipboardCheck,
  FileCode2,
  Home,
  ShieldAlert,
  UserCheck,
  Wrench,
} from "lucide-react";
import { useAuth } from "./Providers";
import { ROLES, type UserRole } from "@/lib/propertysphere/types";

const NAV_LINKS = [
  { href: "/", label: "Search & Listings", icon: Home },
  { href: "/owner", label: "Owner Portal", icon: Building2 },
  { href: "/broker", label: "Broker CRM", icon: ClipboardCheck },
  { href: "/tenant", label: "Tenant & Leases", icon: UserCheck },
  { href: "/facility", label: "Facility Board", icon: Wrench },
  { href: "/admin", label: "Admin & Incidents", icon: ShieldAlert },
  { href: "/api-docs", label: "API Docs", icon: FileCode2 },
];

const ROLE_LABELS: Record<UserRole, string> = {
  property_owner: "Property Owner",
  broker: "Broker",
  prospective_tenant: "Prospective Tenant",
  active_tenant: "Active Tenant",
  facility_manager: "Facility Manager",
  admin: "Administrator",
};

export function Navbar() {
  const pathname = usePathname();
  const { user, switchDemoRole } = useAuth();
  const [switching, setSwitching] = useState(false);

  async function handleRoleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    setSwitching(true);
    try {
      await switchDemoRole(e.target.value as UserRole);
    } finally {
      setSwitching(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">PropertySphere</span>
              <span className="block text-[11px] font-medium text-emerald-700">
                Rental Lifecycle & Facility OS
              </span>
            </div>
          </Link>
        </div>

        <nav className="flex flex-wrap items-center gap-1" aria-label="Primary Navigation">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <label htmlFor="role-switcher" className="text-xs font-medium text-slate-500">
            Active Persona:
          </label>
          <select
            id="role-switcher"
            value={user?.role || "property_owner"}
            disabled={switching}
            onChange={handleRoleChange}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
      </div>
    </header>
  );
}
