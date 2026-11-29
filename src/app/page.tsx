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
import { ArrowRight, Compass, Layers, ShieldCheck, TrendingUp } from "lucide-react";
import type { OverviewData } from "@/types/analytics";
import { ErrorPanel, InfoTooltip, LoadingPanel, SectionHeader } from "@/components/DataState";

const fmtInt = (n: number) => n.toLocaleString("en-US");
const fmtDec = (n: number, d = 2) =>
  n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#0B101B",
  border: "1px solid #1E293B",
  borderRadius: "4px",
  fontSize: "12px",
  color: "#F1F5F9",
};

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

  const monthComparison = useMemo(() => {
    if (!data) return [];
    return (["2025-01", "2025-07"] as const).map((m) => {
      const rows = data.daily_series.filter((d) => d.month === m);
      const obs = rows.reduce((s, r) => s + r.observed, 0);
      const exp = rows.reduce((s, r) => s + r.expected, 0);
      const expo = rows.reduce((s, r) => s + r.exposure, 0);
      const activeStations = Math.max(...rows.map((r) => r.active_stations));
      return {
        month: m,
        label: m === "2025-01" ? "January 2025" : "July 2025",
        days: rows.length,
        activeStations,
        observed: obs,
        expected: exp,
        exposure: expo,
        oe: obs / exp,
      };
    });
  }, [data]);

  const topCategoriesChart = useMemo(() => {
    if (!data) return [];
    return data.site_categories.slice(0, 10);
  }, [data]);

  if (error) return <ErrorPanel message={error} onRetry={load} />;
  if (!data) return <LoadingPanel label="Loading network intelligence overview..." />;

  const { summary, site_categories, oe_histogram, hourly_profile } = data;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Network Overview"
        subtitle="Executive summary of historical charging activity, seasonal demand shifts, and station-level O/E signals across Jan & Jul 2025."
        right={
          <Link
            href="/stations"
            className="inline-flex items-center gap-2 rounded border border-teal-500/40 bg-teal-500/10 px-3 py-1.5 text-xs font-medium text-teal-300 hover:bg-teal-500/20 transition-colors"
          >
            Explore 8,506 Stations <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      {/* Core Network Scale Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded border border-slate-800 bg-[#0F1624] p-4">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400">
            <span>Total Charging Stations</span>
            <InfoTooltip text="8,506 distinct stations with resolved capacity metadata. 6,124 meet priority-ranking thresholds (>=30 observed rows and >=3,000 nominal connector-hours)." />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
            <span className="text-2xl font-semibold text-slate-100">
              {fmtInt(summary.total_stations)}
            </span>
            <span className="text-xs font-mono text-teal-400">
              {fmtInt(summary.eligible_stations)} eligible
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
            {fmtInt(summary.total_connectors)} connectors · {fmtInt(summary.total_piles)} piles ·{" "}
            {fmtDec(summary.total_power_kw / 1000, 1)} MW
          </p>
        </div>

        <div className="rounded border border-slate-800 bg-[#0F1624] p-4">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400">
            <span>Station-Day-Hour Cells</span>
            <InfoTooltip text="10,526,856 original station-day-hour cells compressed losslessly into 1,790,610 frequency-weighted rows for estimation." />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
            <span className="text-2xl font-semibold text-slate-100">
              {fmtInt(summary.original_cells)}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
            {fmtInt(summary.weighted_observations)} frequency-weighted rows
          </p>
        </div>

        <div className="rounded border border-slate-800 bg-[#0F1624] p-4">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400">
            <span>Recorded Transaction Rows</span>
            <InfoTooltip text="Total recorded charging session rows across all 8,506 stations compared against Interaction NB2 out-of-fold expectations." />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
            <span className="text-2xl font-semibold text-slate-100">
              {fmtInt(summary.total_observed_rows)}
            </span>
            <span className="text-xs font-mono text-teal-400">
              O/E {fmtDec(summary.network_oe, 4)}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
            Expected: {fmtInt(Math.round(summary.total_expected_rows))} rows
          </p>
        </div>

        <div className="rounded border border-slate-800 bg-[#0F1624] p-4">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400">
            <span>Nominal Connector-Hours</span>
            <InfoTooltip text="Assumes 24-hour nominal availability across installed connectors. Actual hardware uptime or outages are not directly observed." />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
            <span className="text-2xl font-semibold text-slate-100">
              {fmtInt(summary.total_connector_hours)}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">
            24h nominal availability assumed (historical)
          </p>
        </div>
      </div>

      {/* Investigation Signals & January vs July Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 rounded border border-slate-800 bg-[#0F1624] p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
              <Compass className="h-3.5 w-3.5" />
              <span>Key Network Observations &amp; Signals</span>
            </div>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-300">
              <li className="border-l-2 border-teal-500/60 pl-3">
                <span className="font-semibold text-slate-100">Strong Summer Expansion:</span>{" "}
                Active stations rose from 6,224 in January to 7,925 in July, while recorded
                transactions nearly tripled (2.10M → 6.28M), lifting aggregate O/E from{" "}
                <span className="font-mono text-slate-100">0.9704</span> to{" "}
                <span className="font-mono text-teal-400">1.0887</span>.
              </li>
              <li className="border-l-2 border-amber-500/60 pl-3">
                <span className="font-semibold text-slate-100">Spring Festival Contraction:</span>{" "}
                During Jan 28–31, daily network volume dropped sharply below winter expectations,
                confirming the necessity of the holiday indicator.
              </li>
              <li className="border-l-2 border-sky-500/60 pl-3">
                <span className="font-semibold text-slate-100">Daytime Peak Shift in July:</span>{" "}
                Morning charging (06:00–10:00) intensifies substantially in July relative to January,
                requiring hour × month interactions.
              </li>
              <li className="border-l-2 border-slate-600 pl-3">
                <span className="font-semibold text-slate-100">Right-Skewed Station O/E:</span>{" "}
                Median eligible O/E is <span className="font-mono text-slate-100">0.875</span> (IQR{" "}
                <span className="font-mono">0.441–1.556</span>). Low O/E flags lower-than-expected
                recorded activity for investigation, not an automatic operational fault.
              </li>
            </ul>
          </div>

          {/* Jan vs Jul Compact Comparison Table */}
          <div className="border-t border-slate-800 pt-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              January vs. July 2025 Comparison
            </div>
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-1.5 pr-2 font-medium">Month</th>
                  <th className="py-1.5 px-2 text-right font-medium">Stations</th>
                  <th className="py-1.5 px-2 text-right font-medium">Observed</th>
                  <th className="py-1.5 px-2 text-right font-medium">Expected</th>
                  <th className="py-1.5 pl-2 text-right font-medium">O/E</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {monthComparison.map((m) => (
                  <tr key={m.month}>
                    <td className="py-2 pr-2 font-medium text-slate-200">{m.label}</td>
                    <td className="py-2 px-2 text-right text-slate-300">{fmtInt(m.activeStations)}</td>
                    <td className="py-2 px-2 text-right text-slate-100 font-medium">
                      {fmtInt(m.observed)}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-400">
                      {fmtInt(Math.round(m.expected))}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono font-semibold text-teal-400">
                      {m.oe.toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Daily Network Observed vs Expected */}
        <div className="xl:col-span-7 rounded border border-slate-800 bg-[#0F1624] p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Daily Network Activity: Observed vs. Expected
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {selectedMonth === "2025-01"
                  ? "January 2025 (31 days) — Spring Festival window (Jan 28–31) marked"
                  : "July 2025 (31 days) — Daily recorded transactions vs. Interaction NB2 expectations"}
              </p>
            </div>
            <div className="inline-flex rounded border border-slate-700 bg-[#0B101B] p-0.5 self-start">
              {(["2025-01", "2025-07"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedMonth(m)}
                  className={`px-3 py-1 text-xs font-medium rounded-sm transition-colors ${
                    selectedMonth === m
                      ? "bg-teal-500/20 text-teal-300 border border-teal-500/40"
                      : "text-slate-400 hover:text-slate-200 border border-transparent"
                  }`}
                >
                  {m === "2025-01" ? "Jan 2025" : "Jul 2025"}
                </button>
              ))}
            </div>
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={filteredDaily} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v: string) => v.slice(5)}
                  tick={{ fontSize: 11, fill: "#94A3B8" }}
                  minTickGap={20}
                />
                <YAxis
                  tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
                  tick={{ fontSize: 11, fill: "#94A3B8" }}
                  width={44}
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(value: number, name: string) => [
                    fmtInt(Math.round(value)),
                    name === "Observed" ? "Observed Rows" : "Expected Rows (NB2)",
                  ]}
                  labelFormatter={(label: string) => `Date: ${label}`}
                />
                <Legend wrapperStyle={{ fontSize: "12px", color: "#CBD5E1" }} />
                {selectedMonth === "2025-01" && (
                  <ReferenceLine
                    x="2025-01-28"
                    stroke="#F59E0B"
                    strokeDasharray="3 3"
                    label={{
                      value: "Spring Festival",
                      position: "insideTopRight",
                      fontSize: 10,
                      fill: "#FBBF24",
                    }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="observed"
                  name="Observed"
                  stroke="#14B8A6"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="expected"
                  name="Expected"
                  stroke="#94A3B8"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Hourly Charging Patterns + Network O/E Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 rounded border border-slate-800 bg-[#0F1624] p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-100">
              Hourly Charging Patterns (January vs. July)
              <InfoTooltip text="Exponentiated full-sample Interaction NB2 hour coefficients relative to January 00:00 (baseline = 1.00)." />
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Relative transaction rate per connector-hour across the 24-hour cycle.
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hourly_profile} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  dataKey="hour"
                  tickFormatter={(v: string) => v.slice(0, 2)}
                  tick={{ fontSize: 11, fill: "#94A3B8" }}
                  interval={2}
                />
                <YAxis tick={{ fontSize: 11, fill: "#94A3B8" }} width={36} />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(value: number, name: string) => [`${value.toFixed(2)}×`, name]}
                />
                <Legend wrapperStyle={{ fontSize: "12px", color: "#CBD5E1" }} />
                <Line
                  type="monotone"
                  dataKey="jan_relative_rate"
                  name="January (Baseline)"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="jul_relative_rate"
                  name="July (With Interaction)"
                  stroke="#10B981"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-6 rounded border border-slate-800 bg-[#0F1624] p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Network O/E Distribution (Eligible Stations, N = 6,124)
              <InfoTooltip text="Distribution of Interaction NB2 Observed/Expected ratios across threshold-eligible stations." />
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Amber bars (&lt; 0.50) highlight stations with the lowest recorded activity relative to
              model expectations.
            </p>
            <div className="h-56 w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={oe_histogram} margin={{ top: 8, right: 8, left: 0, bottom: 18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="bin"
                    tick={{ fontSize: 10, fill: "#94A3B8" }}
                    angle={-25}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#94A3B8" }} width={40} />
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value: number) => [fmtInt(value), "Eligible Stations"]}
                  />
                  <Bar dataKey="count" radius={[2, 2, 0, 0]}>
                    {oe_histogram.map((entry) => (
                      <Cell
                        key={entry.bin}
                        fill={
                          entry.bin.startsWith("0–") || entry.bin.startsWith("0.25")
                            ? "#F59E0B"
                            : "#14B8A6"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-3 border-t border-slate-800 pt-3">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center tabular-nums">
              {Object.entries(summary.oe_percentiles_eligible).map(([k, v]) => (
                <div key={k} className="rounded border border-slate-800 bg-[#0B101B] py-1.5 px-1">
                  <div className="text-[10px] uppercase text-slate-500 font-mono">{k}</div>
                  <div className="text-xs font-semibold text-slate-100">{v.toFixed(2)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Station Category Distribution: Bar Chart + Full Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 rounded border border-slate-800 bg-[#0F1624] p-5">
          <h2 className="text-sm font-semibold text-slate-100">
            Top 10 Station Categories by Count
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Network footprint across facility types (Other / 其他 is the model reference level).
          </p>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topCategoriesChart}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: "#94A3B8" }} />
                <YAxis
                  type="category"
                  dataKey="label_en"
                  width={130}
                  tick={{ fontSize: 10, fill: "#CBD5E1" }}
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(value: number) => [fmtInt(value), "Stations"]}
                />
                <Bar dataKey="stations" fill="#14B8A6" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-7 rounded border border-slate-800 bg-[#0F1624] p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                All 16 Station Categories — Volume &amp; O/E Summary
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Aggregate and median station O/E ratios by facility category.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#0B101B] border-b border-slate-800 text-slate-400 font-medium">
                <tr>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 px-2 text-right">Stations</th>
                  <th className="py-2 px-2 text-right">Eligible</th>
                  <th className="py-2 px-2 text-right">Observed</th>
                  <th className="py-2 px-2 text-right">Expected</th>
                  <th className="py-2 px-2 text-right">Agg O/E</th>
                  <th className="py-2 pl-2 text-right">Med O/E</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums">
                {site_categories.map((cat) => (
                  <tr key={cat.category} className="hover:bg-slate-800/40">
                    <td className="py-2 pr-3 font-medium text-slate-200">
                      {cat.label_en}{" "}
                      <span className="text-[11px] text-slate-500">({cat.category})</span>
                    </td>
                    <td className="py-2 px-2 text-right text-slate-300">{fmtInt(cat.stations)}</td>
                    <td className="py-2 px-2 text-right text-slate-400">
                      {fmtInt(cat.eligible_stations)}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-200">{fmtInt(cat.observed)}</td>
                    <td className="py-2 px-2 text-right text-slate-400">
                      {fmtInt(Math.round(cat.expected))}
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-semibold text-teal-400">
                      {cat.aggregate_oe.toFixed(2)}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono text-slate-300">
                      {cat.median_oe.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Natural Workflow Navigation */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <Link
          href="/stations"
          className="group rounded border border-slate-800 bg-[#0F1624] p-4 hover:border-teal-500/40 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-100">
            <span>1. Investigate Individual Stations</span>
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-teal-400" />
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Search all 8,506 stations, filter by category/month, inspect O/E scatterplots, and view daily series.
          </p>
        </Link>

        <Link
          href="/models"
          className="group rounded border border-slate-800 bg-[#0F1624] p-4 hover:border-teal-500/40 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-100">
            <span>2. Evaluate Predictive Models</span>
            <Layers className="h-4 w-4 text-slate-500 group-hover:text-teal-400" />
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Compare Additive NB2, Interaction NB2, and Interaction Poisson across GroupKFold and holdout.
          </p>
        </Link>

        <Link
          href="/validation"
          className="group rounded border border-slate-800 bg-[#0F1624] p-4 hover:border-teal-500/40 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-100">
            <span>3. Verify Statistical Validation</span>
            <ShieldCheck className="h-4 w-4 text-slate-500 group-hover:text-teal-400" />
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Inspect station-level CV separation, chronological holdout, and Azure ML IDENTICAL parity.
          </p>
        </Link>
      </div>
    </div>
  );
}
