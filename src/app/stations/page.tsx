"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  Search,
  X,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { StationDayRecord, StationRecord } from "@/types/analytics";
import { ErrorPanel, InfoTooltip, LoadingPanel, SectionHeader } from "@/components/DataState";

type SortKey = "rank" | "oe" | "obs" | "exp" | "conn" | "kw" | "days" | "instab";
type SortDir = "asc" | "desc";
type MonthAvailability = "all" | "both" | "jan_only" | "jul_only";

const PAGE_SIZE = 50;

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

function oeBadgeClass(oe: number): string {
  if (oe < 0.5) return "bg-amber-500/10 text-amber-300 border-amber-500/30";
  if (oe < 0.9) return "bg-slate-800 text-slate-300 border-slate-700";
  if (oe <= 1.1) return "bg-teal-500/15 text-teal-300 border-teal-500/30";
  return "bg-sky-500/15 text-sky-300 border-sky-500/30";
}

export default function StationIntelligencePage() {
  const [stations, setStations] = useState<StationRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filters & search
  const [search, setSearch] = useState("");
  const [eligibility, setEligibility] = useState<"all" | "eligible" | "ineligible">("eligible");
  const [category, setCategory] = useState<string>("ALL");
  const [monthAvail, setMonthAvail] = useState<MonthAvailability>("all");
  const [oeBand, setOeBand] = useState<"all" | "low" | "below" | "near" | "high">("all");

  // Sorting & pagination
  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState(1);

  // Detail drawer state
  const [selectedStation, setSelectedStation] = useState<StationRecord | null>(null);
  const [stationDays, setStationDays] = useState<StationDayRecord[] | null>(null);
  const [daysLoading, setDaysLoading] = useState(false);
  const [daysError, setDaysError] = useState<string | null>(null);
  const [chunkCache] = useState<Map<number, Record<string, StationDayRecord[]>>>(() => new Map());

  const loadStations = useCallback(() => {
    setError(null);
    fetch("/data/stations.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: StationRecord[]) => setStations(json))
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    loadStations();
  }, [loadStations]);

  const categories = useMemo(() => {
    if (!stations) return [];
    const map = new Map<string, { cat: string; catEn: string; count: number }>();
    for (const s of stations) {
      const existing = map.get(s.cat);
      if (existing) existing.count += 1;
      else map.set(s.cat, { cat: s.cat, catEn: s.catEn, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [stations]);

  const filtered = useMemo(() => {
    if (!stations) return [];
    const q = search.trim().toLowerCase();
    return stations.filter((s) => {
      if (eligibility === "eligible" && !s.elig) return false;
      if (eligibility === "ineligible" && s.elig) return false;
      if (category !== "ALL" && s.cat !== category) return false;
      if (monthAvail === "both" && (s.oeJan === null || s.oeJul === null)) return false;
      if (monthAvail === "jan_only" && (s.oeJan === null || s.oeJul !== null)) return false;
      if (monthAvail === "jul_only" && (s.oeJul === null || s.oeJan !== null)) return false;
      if (oeBand === "low" && s.oe >= 0.5) return false;
      if (oeBand === "below" && (s.oe < 0.5 || s.oe >= 0.9)) return false;
      if (oeBand === "near" && (s.oe < 0.9 || s.oe > 1.1)) return false;
      if (oeBand === "high" && s.oe <= 1.1) return false;
      if (q) {
        return (
          s.id.toLowerCase().includes(q) ||
          s.grid.toLowerCase().includes(q) ||
          s.catEn.toLowerCase().includes(q) ||
          s.cat.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [stations, search, eligibility, category, monthAvail, oeBand]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      let va: number;
      let vb: number;
      if (sortKey === "rank") {
        va = a.rank ?? Number.MAX_SAFE_INTEGER;
        vb = b.rank ?? Number.MAX_SAFE_INTEGER;
      } else if (sortKey === "instab") {
        va = a.instab ?? (sortDir === "asc" ? Number.MAX_SAFE_INTEGER : -1);
        vb = b.instab ?? (sortDir === "asc" ? Number.MAX_SAFE_INTEGER : -1);
      } else {
        va = a[sortKey];
        vb = b[sortKey];
      }
      return sortDir === "asc" ? va - vb : vb - va;
    });
    return arr;
  }, [filtered, sortKey, sortDir]);

  // Deterministic stride sample (max 450 points) for fast responsive ScatterChart
  const scatterPoints = useMemo(() => {
    if (sorted.length === 0) return [];
    const maxPts = 450;
    const step = Math.max(1, Math.floor(sorted.length / maxPts));
    const pts = [];
    for (let i = 0; i < sorted.length && pts.length < maxPts; i += step) {
      const s = sorted[i];
      pts.push({
        id: s.id,
        exp: Number(s.exp.toFixed(1)),
        obs: s.obs,
        oe: s.oe,
        catEn: s.catEn,
      });
    }
    return pts;
  }, [sorted]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = useMemo(
    () => sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [sorted, currentPage]
  );

  const toggleSort = (key: SortKey) => {
    setPage(1);
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "rank" || key === "oe" ? "asc" : "desc");
    }
  };

  const openStationDetail = async (station: StationRecord) => {
    setSelectedStation(station);
    setDaysError(null);
    const numId = parseInt(station.id.split("_")[1] ?? "0", 10);
    const chunkId = numId % 64;
    const cached = chunkCache.get(chunkId);
    if (cached) {
      setStationDays(cached[station.id] ?? []);
      return;
    }
    setDaysLoading(true);
    setStationDays(null);
    try {
      const res = await fetch(`/data/station_days/chunk_${String(chunkId).padStart(2, "0")}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as Record<string, StationDayRecord[]>;
      chunkCache.set(chunkId, json);
      setStationDays(json[station.id] ?? []);
    } catch (e) {
      setDaysError(e instanceof Error ? e.message : "Failed to load daily series");
    } finally {
      setDaysLoading(false);
    }
  };

  const downloadCsv = () => {
    const headers = [
      "station_id",
      "priority_rank",
      "meets_threshold",
      "site_category",
      "site_category_en",
      "grid_cell",
      "installed_connectors",
      "installed_piles",
      "installed_power_kw",
      "observed_days",
      "nominal_installed_connector_hours",
      "observed_rows",
      "expected_rows",
      "oe_interaction",
      "oe_jan",
      "oe_jul",
      "oe_month_instability",
      "oe_lo_block7",
      "oe_hi_block7",
      "oe_lo_combined",
      "oe_hi_combined",
      "capacity_status",
    ];
    const escape = (v: string | number | boolean | null) => {
      if (v === null || v === undefined) return "";
      const s = String(v);
      return s.includes(",") || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      headers.join(","),
      ...sorted.map((s) =>
        [
          s.id,
          s.rank,
          s.elig,
          s.cat,
          s.catEn,
          s.grid,
          s.conn,
          s.piles,
          s.kw,
          s.days,
          s.expo,
          s.obs,
          s.exp,
          s.oe,
          s.oeJan,
          s.oeJul,
          s.instab,
          s.lo7,
          s.hi7,
          s.loComb,
          s.hiComb,
          s.cap,
        ]
          .map(escape)
          .join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ev_stations_${eligibility}_${sorted.length}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (error) return <ErrorPanel message={error} onRetry={loadStations} />;
  if (!stations) return <LoadingPanel label="Loading 8,506 stations..." />;

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ArrowUpDown className="h-3 w-3 text-slate-500" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-teal-400" />
    ) : (
      <ArrowDown className="h-3 w-3 text-teal-400" />
    );
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Station Intelligence"
        subtitle="Explore individual stations, compare observed vs. expected activity, inspect seasonal instability, and drill into daily profiles."
        right={
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-2 rounded border border-slate-700 bg-[#0F1624] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-teal-500/40 hover:text-teal-300 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-teal-400" />
            Export Filtered CSV ({fmtInt(sorted.length)})
          </button>
        }
      />

      {/* O/E Interpretation Guide */}
      <div className="rounded border border-slate-800 bg-[#0F1624] px-4 py-3 text-xs text-slate-300 flex items-start gap-2.5">
        <Info className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div>
            <span className="font-semibold text-slate-100">Interpreting O/E (Observed / Expected): </span>
            <span className="text-amber-300 font-medium">Below 1</span> = observed activity is lower
            than expected; <span className="text-teal-300 font-medium">Around 1</span> = broadly
            aligned with expectations; <span className="text-sky-300 font-medium">Above 1</span> =
            higher than expected.
          </div>
          <div className="text-slate-400">
            O/E is a diagnostic signal—do not interpret low or high O/E alone as operationally
            &ldquo;bad&rdquo; or &ldquo;good.&rdquo; Exposure uses nominal 24-hour installed
            connector-hours without confirmed actual uptime.
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded border border-slate-800 bg-[#0F1624] p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Station / Grid Search
            </label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. ST_005578 or 9898_4387"
                className="w-full rounded border border-slate-700 bg-[#0B101B] pl-8 pr-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Priority Eligibility
            </label>
            <select
              value={eligibility}
              onChange={(e) => {
                setEligibility(e.target.value as "all" | "eligible" | "ineligible");
                setPage(1);
              }}
              className="w-full rounded border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
            >
              <option value="eligible">Eligible Only (6,124)</option>
              <option value="all">All Stations (8,506)</option>
              <option value="ineligible">Below Threshold (2,382)</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Station Category
            </label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="w-full rounded border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
            >
              <option value="ALL">All Categories (16)</option>
              {categories.map((c) => (
                <option key={c.cat} value={c.cat}>
                  {c.catEn} ({c.cat}) — {fmtInt(c.count)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Available Months
            </label>
            <select
              value={monthAvail}
              onChange={(e) => {
                setMonthAvail(e.target.value as MonthAvailability);
                setPage(1);
              }}
              className="w-full rounded border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
            >
              <option value="all">All Coverage Patterns</option>
              <option value="both">Both Jan &amp; Jul 2025</option>
              <option value="jan_only">January 2025 Only</option>
              <option value="jul_only">July 2025 Only</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              O/E Activity Band
            </label>
            <select
              value={oeBand}
              onChange={(e) => {
                setOeBand(e.target.value as "all" | "low" | "below" | "near" | "high");
                setPage(1);
              }}
              className="w-full rounded border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
            >
              <option value="all">All O/E Ratios</option>
              <option value="low">Below 0.50</option>
              <option value="below">0.50 – 0.90</option>
              <option value="near">0.90 – 1.10 (Aligned)</option>
              <option value="high">Above 1.10</option>
            </select>
          </div>
        </div>
      </div>

      {/* Interactive Observed vs Expected Scatterplot */}
      <div className="rounded border border-slate-800 bg-[#0F1624] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Station-Level Comparison: Expected vs. Observed Transactions
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Showing {fmtInt(scatterPoints.length)} representative stations from the{" "}
              {fmtInt(sorted.length)} matching records. Points below the diagonal indicate O/E &lt; 1.
            </p>
          </div>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis
                type="number"
                dataKey="exp"
                name="Expected"
                tick={{ fontSize: 10, fill: "#94A3B8" }}
                tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                label={{
                  value: "Expected Rows (Interaction NB2)",
                  position: "insideBottom",
                  offset: -2,
                  fontSize: 10,
                  fill: "#64748B",
                }}
              />
              <YAxis
                type="number"
                dataKey="obs"
                name="Observed"
                tick={{ fontSize: 10, fill: "#94A3B8" }}
                tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                width={44}
              />
              <ZAxis range={[22, 22]} />
              <Tooltip
                contentStyle={CHART_TOOLTIP_STYLE}
                cursor={{ strokeDasharray: "3 3", stroke: "#475569" }}
                formatter={(value: number, name: string) => [fmtInt(Math.round(value)), name]}
                labelFormatter={(_label, payload) => {
                  const p = payload?.[0]?.payload as { id?: string; oe?: number; catEn?: string } | undefined;
                  return p ? `${p.id} (${p.catEn}) · O/E ${p.oe?.toFixed(3)}` : "";
                }}
              />
              <Scatter name="Stations" data={scatterPoints} fill="#14B8A6" fillOpacity={0.7} />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Data Table */}
      <div className="rounded border border-slate-800 bg-[#0F1624] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0B101B] border-b border-slate-800 text-slate-400 font-medium">
              <tr>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("rank")}
                    className="inline-flex items-center gap-1 hover:text-slate-100"
                  >
                    Rank <SortIcon col="rank" />
                  </button>
                </th>
                <th className="py-2.5 px-3">Station ID</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("conn")}
                    className="inline-flex items-center gap-1 hover:text-slate-100"
                  >
                    Conn. <SortIcon col="conn" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("kw")}
                    className="inline-flex items-center gap-1 hover:text-slate-100"
                  >
                    kW <SortIcon col="kw" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("obs")}
                    className="inline-flex items-center gap-1 hover:text-slate-100"
                  >
                    Observed <SortIcon col="obs" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("exp")}
                    className="inline-flex items-center gap-1 hover:text-slate-100"
                  >
                    Expected <SortIcon col="exp" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("oe")}
                    className="inline-flex items-center gap-1 hover:text-slate-100"
                  >
                    O/E Ratio <SortIcon col="oe" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("instab")}
                    className="inline-flex items-center gap-1 hover:text-slate-100"
                  >
                    Instab. <SortIcon col="instab" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">Indicator Band</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 tabular-nums">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    No stations match the current filters.
                  </td>
                </tr>
              ) : (
                pageRows.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => openStationDetail(s)}
                    className="cursor-pointer hover:bg-teal-500/5 transition-colors"
                  >
                    <td className="py-2 px-3 font-mono text-slate-400">
                      {s.rank ? `#${s.rank}` : "—"}
                    </td>
                    <td className="py-2 px-3 font-mono font-medium text-teal-400">{s.id}</td>
                    <td className="py-2 px-3 text-slate-300">
                      {s.catEn} <span className="text-[11px] text-slate-500">({s.cat})</span>
                    </td>
                    <td className="py-2 px-3 text-right text-slate-300">{s.conn}</td>
                    <td className="py-2 px-3 text-right text-slate-400">{fmtDec(s.kw, 0)}</td>
                    <td className="py-2 px-3 text-right text-slate-100 font-medium">
                      {fmtInt(s.obs)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-400">{fmtDec(s.exp, 1)}</td>
                    <td className="py-2 px-3 text-right">
                      <span
                        className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-mono font-semibold ${oeBadgeClass(
                          s.oe
                        )}`}
                      >
                        {s.oe.toFixed(3)}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-400">
                      {s.instab !== null ? s.instab.toFixed(3) : "—"}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-[11px] text-slate-500">
                      {s.loComb.toFixed(2)}–{s.hiComb.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-800 bg-[#0B101B] px-4 py-2.5 text-xs text-slate-400">
          <div>
            Showing{" "}
            <span className="font-medium text-slate-200">
              {sorted.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}
            </span>{" "}
            to{" "}
            <span className="font-medium text-slate-200">
              {Math.min(currentPage * PAGE_SIZE, sorted.length)}
            </span>{" "}
            of <span className="font-medium text-slate-200">{fmtInt(sorted.length)}</span> stations
            (select any row to inspect)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0F1624] px-2.5 py-1 text-slate-200 disabled:opacity-40 hover:bg-slate-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="tabular-nums font-mono">
              Page {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0F1624] px-2.5 py-1 text-slate-200 disabled:opacity-40 hover:bg-slate-800"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Station Detail Slide-Over Drawer */}
      {selectedStation && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl bg-[#0B101B] h-full overflow-y-auto shadow-2xl border-l border-slate-800 p-6 space-y-6">
            <div className="flex items-start justify-between border-b border-slate-800 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold font-mono text-slate-100">
                    {selectedStation.id}
                  </h2>
                  {selectedStation.rank && (
                    <span className="rounded bg-slate-800 border border-slate-700 px-2 py-0.5 text-xs font-mono text-slate-200">
                      Priority Rank #{selectedStation.rank}
                    </span>
                  )}
                  <span
                    className={`rounded border px-2 py-0.5 text-xs font-medium ${
                      selectedStation.elig
                        ? "bg-teal-500/15 text-teal-300 border-teal-500/30"
                        : "bg-slate-800 text-slate-400 border-slate-700"
                    }`}
                  >
                    {selectedStation.elig ? "Eligible" : "Below Threshold"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {selectedStation.catEn} ({selectedStation.cat}) · Grid Cell{" "}
                  <span className="font-mono text-slate-300">{selectedStation.grid}</span> ·
                  Capacity: <span className="font-mono text-slate-300">{selectedStation.cap}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStation(null)}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                aria-label="Close station detail"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              <div className="rounded border border-slate-800 bg-[#0F1624] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Observed Rows
                </div>
                <div className="mt-1 text-base font-semibold text-slate-100">
                  {fmtInt(selectedStation.obs)}
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-[#0F1624] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Expected Rows
                </div>
                <div className="mt-1 text-base font-semibold text-slate-100">
                  {fmtDec(selectedStation.exp, 2)}
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-[#0F1624] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">O/E Ratio</div>
                <div className="mt-1 text-base font-mono font-semibold text-teal-400">
                  {selectedStation.oe.toFixed(4)}
                </div>
              </div>
              <div className="rounded border border-slate-800 bg-[#0F1624] p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Observed Days
                </div>
                <div className="mt-1 text-base font-semibold text-slate-100">
                  {selectedStation.days}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded border border-slate-800 bg-[#0F1624] p-4 space-y-2 tabular-nums">
                <div className="font-semibold text-slate-200">Installed Infrastructure</div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Connectors</span>
                  <span className="font-medium text-slate-100">{selectedStation.conn}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Charging Piles</span>
                  <span className="font-medium text-slate-100">{selectedStation.piles}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Installed Power</span>
                  <span className="font-medium text-slate-100">
                    {fmtDec(selectedStation.kw, 1)} kW
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Nominal Connector-Hours</span>
                  <span className="font-medium text-slate-100">
                    {fmtInt(selectedStation.expo)}
                  </span>
                </div>
              </div>

              <div className="rounded border border-slate-800 bg-[#0F1624] p-4 space-y-2 tabular-nums">
                <div className="font-semibold text-slate-200">
                  Seasonal &amp; Descriptive Indicators
                  <InfoTooltip text="Descriptive model-based indicators (block-7 + parameter uncertainty), NOT validated 95% confidence intervals." />
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">January O/E</span>
                  <span className="font-mono text-slate-100">
                    {selectedStation.oeJan !== null ? selectedStation.oeJan.toFixed(4) : "N/A"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">July O/E</span>
                  <span className="font-mono text-slate-100">
                    {selectedStation.oeJul !== null ? selectedStation.oeJul.toFixed(4) : "N/A"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Month Instability |ln(Jul/Jan)|</span>
                  <span className="font-mono text-slate-100">
                    {selectedStation.instab !== null ? selectedStation.instab.toFixed(4) : "N/A"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Block-7 Indicator Range</span>
                  <span className="font-mono text-slate-300">
                    {selectedStation.lo7.toFixed(3)} – {selectedStation.hi7.toFixed(3)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Combined Indicator Range</span>
                  <span className="font-mono text-slate-300">
                    {selectedStation.loComb.toFixed(3)} – {selectedStation.hiComb.toFixed(3)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded border border-slate-800 bg-[#0F1624] p-4">
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-slate-100">
                  Daily Observed vs. Expected Activity
                </h3>
                <p className="text-xs text-slate-400">
                  Station-day out-of-fold counts from{" "}
                  <span className="font-mono">azure_station_day_oof.parquet</span>
                </p>
              </div>
              {daysLoading && (
                <div className="h-56 flex items-center justify-center text-xs text-slate-400 font-mono">
                  Loading station daily series...
                </div>
              )}
              {daysError && <div className="text-xs text-rose-400">{daysError}</div>}
              {!daysLoading && !daysError && stationDays && (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={stationDays} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis
                        dataKey="d"
                        tickFormatter={(v: string) => v.slice(5)}
                        tick={{ fontSize: 10, fill: "#94A3B8" }}
                        minTickGap={18}
                      />
                      <YAxis tick={{ fontSize: 10, fill: "#94A3B8" }} width={36} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: "11px", color: "#CBD5E1" }} />
                      <Line
                        type="monotone"
                        dataKey="o"
                        name="Observed"
                        stroke="#14B8A6"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="e"
                        name="Expected"
                        stroke="#94A3B8"
                        strokeWidth={1.75}
                        strokeDasharray="4 4"
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
