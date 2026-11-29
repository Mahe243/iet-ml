"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, Calendar, Layers, Server } from "lucide-react";
import type { OverviewData } from "@/types/analytics";
import { ErrorPanel, InfoTooltip, LoadingPanel, SectionHeader } from "@/components/DataState";

const fmtInt = (n: number) => n.toLocaleString("en-US");
const fmtDec = (n: number, d = 2) =>
  n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export default function NetworkOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<"2025-01" | "2025-07">("2025-01");

  const load = () => {
    setError(null);
    fetch("/data/overview.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: OverviewData) => setData(json))
      .catch((err: Error) => setError(err.message));
  };

  useEffect(() => {
    load();
  }, []);

  const filteredDaily = useMemo(() => {
    if (!data) return [];
    return data.daily_series.filter((d) => d.month === selectedMonth);
  }, [data, selectedMonth]);

  if (error) return <ErrorPanel message={error} onRetry={load} />;
  if (!data) return <LoadingPanel label="Loading network overview..." />;

  const { summary, site_categories, oe_histogram, hourly_profile } = data;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Network Overview"
        subtitle="Historical performance, exposure scale, and seasonal demand structure across the validated Phase 3 panel."
        right={
          <div className="flex items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-md px-3 py-1.5">
            <Calendar className="h-3.5 w-3.5 text-teal-700" />
            <span>Coverage: Jan 2025 &amp; Jul 2025 ({summary.coverage_days} days)</span>
          </div>
        }
      />

      {/* Core Network Scale & Study Design Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>CHARGING STATIONS</span>
            <InfoTooltip text="Total distinct stations in the validated panel. 6,124 meet eligibility thresholds (>=30 observed rows and >=3,000 nominal connector-hours)." />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-slate-900">
              {fmtInt(summary.total_stations)}
            </span>
            <span className="text-xs text-slate-500">
              {fmtInt(summary.eligible_stations)} eligible
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {fmtInt(summary.total_connectors)} connectors · {fmtInt(summary.total_piles)} piles ·{" "}
            {fmtDec(summary.total_power_kw / 1000, 1)} MW
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>PANEL OBSERVATIONS</span>
            <InfoTooltip text="Identical station-day-hour covariate cells are collapsed using frequency weights (freq) without changing the likelihood." />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-slate-900">
              {fmtInt(summary.weighted_observations)}
            </span>
            <span className="text-xs text-slate-500">weighted rows</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {fmtInt(summary.original_cells)} original station-day-hour cells
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>NETWORK ACTIVITY (O / E)</span>
            <InfoTooltip text="Aggregate Observed / Expected transaction rows across all 8,506 stations using Interaction NB2 out-of-fold expectations." />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-slate-900">
              {fmtDec(summary.network_oe, 4)}
            </span>
            <span className="text-xs text-slate-500">
              ({fmtInt(summary.total_observed_rows)} / {fmtInt(Math.round(summary.total_expected_rows))})
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {(summary.total_connector_hours / 1e6).toFixed(2)}M nominal connector-hours
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>MODELING &amp; VALIDATION</span>
            <InfoTooltip text="Three count specifications evaluated via 5-fold GroupKFold (grouped by station, seed 11) and chronological holdout." />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-slate-900">
              {summary.model_specifications} Specs · {summary.cv_folds}-Fold CV
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600">
            GroupKFold (seed {summary.fold_seed}) + Chronological holdout
          </p>
        </div>
      </div>

      {/* Daily Time Series + Diurnal Profile */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Daily Network Observed vs. Expected Transactions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedMonth === "2025-01"
                  ? "January 2025 (31 days) — Spring Festival window (Jan 28–31) shows sharp demand contraction"
                  : "July 2025 (31 days) — Sustained summer utilization above winter baseline"}
              </p>
            </div>
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 self-start">
              {(["2025-01", "2025-07"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedMonth(m)}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                    selectedMonth === m
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {m === "2025-01" ? "Jan 2025" : "Jul 2025"}
                </button>
              ))}
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={filteredDaily} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v: string) => v.slice(5)}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  minTickGap={20}
                />
                <YAxis
                  tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  width={44}
                />
                <Tooltip
                  contentStyle={{
                    fontSize: "12px",
                    borderRadius: "6px",
                    border: "1px solid #e2e8f0",
                  }}
                  formatter={(value: number, name: string) => [
                    fmtInt(Math.round(value)),
                    name === "Observed" ? "Observed Rows" : "Expected Rows (NB2)",
                  ]}
                  labelFormatter={(label: string) => `Date: ${label}`}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {selectedMonth === "2025-01" && (
                  <ReferenceLine
                    x="2025-01-28"
                    stroke="#b45309"
                    strokeDasharray="3 3"
                    label={{
                      value: "Spring Festival",
                      position: "insideTopLeft",
                      fontSize: 10,
                      fill: "#b45309",
                    }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="observed"
                  name="Observed"
                  stroke="#0f766e"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="expected"
                  name="Expected"
                  stroke="#64748b"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Fitted Diurnal Rate Multiplier (Jan vs. Jul)
              <InfoTooltip text="Exponentiated full-sample Interaction NB2 hour coefficients relative to January 00:00 (baseline = 1.00)." />
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Demonstrates why hour × month interactions are required: July morning demand (06:00–10:00) surges sharply.
            </p>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hourly_profile} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="hour"
                  tickFormatter={(v: string) => v.slice(0, 2)}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  interval={2}
                />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} width={36} />
                <Tooltip
                  contentStyle={{
                    fontSize: "12px",
                    borderRadius: "6px",
                    border: "1px solid #e2e8f0",
                  }}
                  formatter={(value: number, name: string) => [
                    `${value.toFixed(2)}×`,
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line
                  type="monotone"
                  dataKey="jan_relative_rate"
                  name="January (Baseline)"
                  stroke="#0369a1"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="jul_relative_rate"
                  name="July (With Interaction)"
                  stroke="#0f766e"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Site Category Performance + O/E Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Station Composition &amp; Aggregate O/E by Site Category
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                All 16 site categories present in the dataset. Other (其他) serves as the model reference level.
              </p>
            </div>
            <Link
              href="/stations"
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
            >
              Explore stations <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-3">Site Category</th>
                  <th className="py-2 px-3 text-right">Stations</th>
                  <th className="py-2 px-3 text-right">Eligible</th>
                  <th className="py-2 px-3 text-right">Observed</th>
                  <th className="py-2 px-3 text-right">Expected</th>
                  <th className="py-2 px-3 text-right">Agg O/E</th>
                  <th className="py-2 pl-3 text-right">Median O/E</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {site_categories.map((cat) => (
                  <tr key={cat.category} className="hover:bg-slate-50">
                    <td className="py-2 pr-3 font-medium text-slate-800">
                      <span>{cat.label_en}</span>
                      <span className="ml-1.5 text-[11px] text-slate-400">{cat.category}</span>
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700">{fmtInt(cat.stations)}</td>
                    <td className="py-2 px-3 text-right text-slate-600">
                      {fmtInt(cat.eligible_stations)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700">{fmtInt(cat.observed)}</td>
                    <td className="py-2 px-3 text-right text-slate-600">
                      {fmtInt(Math.round(cat.expected))}
                    </td>
                    <td className="py-2 px-3 text-right font-medium text-slate-900">
                      {cat.aggregate_oe.toFixed(2)}
                    </td>
                    <td className="py-2 pl-3 text-right text-slate-600">
                      {cat.median_oe.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Eligible Station O/E Ratio Distribution
              <InfoTooltip text="Distribution of Interaction NB2 Observed/Expected ratios across the 6,124 threshold-eligible stations." />
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Right-skewed utilization: median O/E is {summary.oe_percentiles_eligible.p50.toFixed(3)}, while the 95th percentile reaches {summary.oe_percentiles_eligible.p95.toFixed(2)}.
            </p>

            <div className="h-64 w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={oe_histogram} margin={{ top: 8, right: 8, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="bin"
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    angle={-30}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} width={40} />
                  <Tooltip
                    contentStyle={{
                      fontSize: "12px",
                      borderRadius: "6px",
                      border: "1px solid #e2e8f0",
                    }}
                    formatter={(value: number) => [fmtInt(value), "Eligible Stations"]}
                  />
                  <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                    {oe_histogram.map((entry) => (
                      <Cell
                        key={entry.bin}
                        fill={
                          entry.bin.startsWith("0–") || entry.bin.startsWith("0.25")
                            ? "#b45309"
                            : "#0f766e"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="text-xs font-medium text-slate-500 mb-2">
              ELIGIBLE STATION O/E PERCENTILES (N = 6,124)
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center tabular-nums">
              {Object.entries(summary.oe_percentiles_eligible).map(([k, v]) => (
                <div key={k} className="rounded border border-slate-200 bg-slate-50 py-1.5 px-1">
                  <div className="text-[10px] uppercase text-slate-500">{k}</div>
                  <div className="text-xs font-semibold text-slate-900">{v.toFixed(2)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Navigation Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/stations"
          className="group rounded-lg border border-slate-200 bg-white p-4 hover:border-teal-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Station Intelligence</span>
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-teal-700" />
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Search, filter, and rank all 8,506 stations by O/E ratio, inspect daily time series, and export CSV.
          </p>
        </Link>

        <Link
          href="/models"
          className="group rounded-lg border border-slate-200 bg-white p-4 hover:border-teal-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Model Performance</span>
            <Layers className="h-4 w-4 text-slate-400 group-hover:text-teal-700" />
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Compare Additive NB2, Interaction NB2, and Interaction Poisson across GroupKFold and chronological holdout.
          </p>
        </Link>

        <Link
          href="/validation"
          className="group rounded-lg border border-slate-200 bg-white p-4 hover:border-teal-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Model Validation</span>
            <Server className="h-4 w-4 text-slate-400 group-hover:text-teal-700" />
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Inspect the Azure ML parity audit (verdict: IDENTICAL, Spearman 1.000000, max rank shift 1).
          </p>
        </Link>
      </div>
    </div>
  );
}
