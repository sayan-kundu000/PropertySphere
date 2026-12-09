"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SafeUser, UserRole } from "@/lib/propertysphere/types";

interface AuthContextValue {
  user: SafeUser | null;
  accessToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  switchDemoRole: (role: UserRole) => Promise<void>;
  logout: () => Promise<void>;
  apiFetch: <T = unknown>(path: string, init?: RequestInit) => Promise<T>;
}

const DEMO_EMAILS: Record<UserRole, string> = {
  property_owner: "owner@propertysphere.dev",
  broker: "broker@propertysphere.dev",
  prospective_tenant: "prospect@propertysphere.dev",
  active_tenant: "tenant@propertysphere.dev",
  facility_manager: "facility@propertysphere.dev",
  admin: "admin@propertysphere.dev",
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 5000, retry: 1 },
        },
      })
  );
  const [user, setUser] = useState<SafeUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedToken = typeof window !== "undefined" ? localStorage.getItem("ps_access_token") : null;
    const savedUser = typeof window !== "undefined" ? localStorage.getItem("ps_user") : null;
    if (savedToken && savedUser) {
      try {
        setAccessToken(savedToken);
        setUser(JSON.parse(savedUser) as SafeUser);
        setLoading(false);
        return;
      } catch {
        // Fall through to default demo login
      }
    }
    // Auto-sign into owner demo persona for instant frictionless evaluation, switchable anytime
    fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: DEMO_EMAILS.property_owner, password: "Demo@1234" }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.accessToken && data?.user) {
          setAccessToken(data.accessToken);
          setUser(data.user);
          localStorage.setItem("ps_access_token", data.accessToken);
          localStorage.setItem("ps_user", JSON.stringify(data.user));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string) {
    const res = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Authentication failed");
    setAccessToken(data.accessToken);
    setUser(data.user);
    localStorage.setItem("ps_access_token", data.accessToken);
    localStorage.setItem("ps_user", JSON.stringify(data.user));
    queryClient.invalidateQueries();
  }

  async function switchDemoRole(role: UserRole) {
    await login(DEMO_EMAILS[role], "Demo@1234");
  }

  async function logout() {
    if (accessToken) {
      await fetch("/api/v1/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      }).catch(() => {});
    }
    setAccessToken(null);
    setUser(null);
    localStorage.removeItem("ps_access_token");
    localStorage.removeItem("ps_user");
    queryClient.invalidateQueries();
  }

  async function apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (!headers.has("Content-Type") && init.body) {
      headers.set("Content-Type", "application/json");
    }
    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
    const res = await fetch(`/api/v1${path}`, { ...init, headers });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.message || json.error || `Request failed (${res.status})`);
    }
    return json as T;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{ user, accessToken, loading, login, switchDemoRole, logout, apiFetch }}>
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside Providers");
  return ctx;
}
