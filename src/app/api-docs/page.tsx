"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileCode2, Play } from "lucide-react";

export default function ApiDocsPage() {
  const [healthOut, setHealthOut] = useState<string>("");

  const specQ = useQuery({
    queryKey: ["openapi-spec"],
    queryFn: async () => {
      const res = await fetch("/api/v1/openapi.json");
      return res.json();
    },
  });

  async function probeHealth() {
    const res = await fetch("/api/v1/health");
    const json = await res.json();
    setHealthOut(JSON.stringify(json, null, 2));
  }

  const paths = (specQ.data?.paths || {}) as Record<string, Record<string, { summary?: string }>>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <FileCode2 className="h-6 w-6 text-emerald-600" />
            PropertySphere OpenAPI 3.0 Explorer
          </h1>
          <p className="text-sm text-slate-500">
            Interactive API contract documentation (Assessment 13). Spec JSON available at{" "}
            <a href="/api/v1/openapi.json" className="font-semibold text-emerald-700 underline">
              /api/v1/openapi.json
            </a>
            .
          </p>
        </div>
        <button
          type="button"
          onClick={probeHealth}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <Play className="h-3.5 w-3.5" /> Live Health Probe
        </button>
      </div>

      {healthOut && (
        <pre className="rounded-xl bg-slate-900 p-4 text-xs text-emerald-300 overflow-x-auto">{healthOut}</pre>
      )}

      <div className="space-y-2">
        {Object.entries(paths).map(([route, methods]) => (
          <div key={route} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="font-mono text-sm font-bold text-slate-900">/api/v1{route}</p>
            <div className="mt-2 space-y-1">
              {Object.entries(methods).map(([verb, meta]) => (
                <div key={verb} className="flex items-center gap-3 text-xs">
                  <span className="w-16 rounded bg-emerald-100 px-2 py-0.5 text-center font-bold uppercase text-emerald-800">
                    {verb}
                  </span>
                  <span className="text-slate-600">{meta.summary}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
