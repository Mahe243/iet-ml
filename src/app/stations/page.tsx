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
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { StationDayRecord, StationRecord } from "@/types/analytics";
import { ErrorPanel, InfoTooltip, LoadingPanel, SectionHeader } from "@/components/DataState";

type SortKey = "rank" | "oe" | "obs" | "exp" | "conn" | "kw" | "days" | "instab";
type SortDir = "asc" | "desc";

const PAGE_SIZE = 50;

const fmtInt = (n: number) => n.toLocaleString("en-US");
const fmtDec = (n: number, d = 2) =>
  n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

function oeBadgeClass(oe: number): string {
  if (oe < 0.5) return "bg-amber-50 text-amber-800 border-amber-200";
  if (oe < 0.9) return "bg-slate-100 text-slate-700 border-slate-200";
  if (oe <= 1.1) return "bg-teal-50 text-teal-800 border-teal-200";
  return "bg-sky-50 text-sky-800 border-sky-200";
}

export default function StationIntelligencePage() {
  const [stations, setStations] = useState<StationRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filters & search
  const [search, setSearch] = useState("");
  const [eligibility, setEligibility] = useState<"all" | "eligible" | "ineligible">("eligible");
  const [category, setCategory] = useState<string>("ALL");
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
  }, [stations, search, eligibility, category, oeBand]);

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
  if (!stations) return <LoadingPanel label="Loading 8,506 charging stations..." />;

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ArrowUpDown className="h-3 w-3 text-slate-400" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-teal-700" />
    ) : (
      <ArrowDown className="h-3 w-3 text-teal-700" />
    );
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Station Intelligence"
        subtitle="Station-level Observed-to-Expected (O/E) diagnostics, priority rankings, and daily activity profiles."
        right={
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-teal-700" />
            Export Filtered CSV ({fmtInt(sorted.length)})
          </button>
        }
      />

      {/* O/E Definition Banner */}
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 flex items-start gap-2.5">
        <Info className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-slate-800">Mathematical Definition: </span>
          <span className="font-mono text-slate-800">O/E = observed_rows / expected_rows</span>, where{" "}
          <span className="font-mono">expected_rows</span> is the sum of out-of-fold expected transaction counts from the{" "}
          <span className="font-semibold">Interaction NB2</span> model with exposure offset{" "}
          <span className="font-mono">log(nominal_installed_connector_hours)</span>. An O/E below 1.0 indicates fewer recorded sessions than expected given the station&apos;s installed capacity, site category, local grid density, and temporal schedule.{" "}
          <span className="font-semibold text-slate-800">Priority Rank (1–6,124)</span> orders threshold-eligible stations from lowest O/E (Rank 1 = 0.0031) to highest O/E.
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              SEARCH STATION OR GRID CELL
            </label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. ST_005578 or 9898_4387"
                className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              THRESHOLD ELIGIBILITY
            </label>
            <select
              value={eligibility}
              onChange={(e) => {
                setEligibility(e.target.value as "all" | "eligible" | "ineligible");
                setPage(1);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="eligible">Eligible Only (6,124 · &ge;30 rows &amp; &ge;3,000 conn-hrs)</option>
              <option value="all">All Stations (8,506)</option>
              <option value="ineligible">Below Threshold Only (2,382)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              SITE CATEGORY
            </label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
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
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              O/E PERFORMANCE BAND
            </label>
            <select
              value={oeBand}
              onChange={(e) => {
                setOeBand(e.target.value as "all" | "low" | "below" | "near" | "high");
                setPage(1);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="all">All O/E Ratios</option>
              <option value="low">Low Activity (&lt; 0.50)</option>
              <option value="below">Below Expected (0.50 – 0.90)</option>
              <option value="near">Near Expected (0.90 – 1.10)</option>
              <option value="high">Above Expected (&gt; 1.10)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="py-2.5 px-3">
                  <button type="button" onClick={() => toggleSort("rank")} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Rank <SortIcon col="rank" />
                  </button>
                </th>
                <th className="py-2.5 px-3">Station ID</th>
                <th className="py-2.5 px-3">Site Category</th>
                <th className="py-2.5 px-3">Grid Cell</th>
                <th className="py-2.5 px-3 text-right">
                  <button type="button" onClick={() => toggleSort("conn")} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Conn. <SortIcon col="conn" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button type="button" onClick={() => toggleSort("kw")} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Power (kW) <SortIcon col="kw" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button type="button" onClick={() => toggleSort("obs")} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Observed <SortIcon col="obs" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button type="button" onClick={() => toggleSort("exp")} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Expected <SortIcon col="exp" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button type="button" onClick={() => toggleSort("oe")} className="inline-flex items-center gap-1 hover:text-slate-900">
                    O/E Ratio <SortIcon col="oe" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button type="button" onClick={() => toggleSort("instab")} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Month Instab. <SortIcon col="instab" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-500">
                    No stations match the current filters.
                  </td>
                </tr>
              ) : (
                pageRows.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => openStationDetail(s)}
                    className="cursor-pointer hover:bg-teal-50/40 transition-colors"
                  >
                    <td className="py-2 px-3 font-mono text-slate-600">
                      {s.rank ? `#${s.rank}` : "—"}
                    </td>
                    <td className="py-2 px-3 font-mono font-medium text-teal-800">{s.id}</td>
                    <td className="py-2 px-3 text-slate-700">
                      {s.catEn} <span className="text-[11px] text-slate-400">({s.cat})</span>
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-500">{s.grid}</td>
                    <td className="py-2 px-3 text-right text-slate-700">{s.conn}</td>
                    <td className="py-2 px-3 text-right text-slate-700">{fmtDec(s.kw, 0)}</td>
                    <td className="py-2 px-3 text-right text-slate-900 font-medium">
                      {fmtInt(s.obs)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600">{fmtDec(s.exp, 1)}</td>
                    <td className="py-2 px-3 text-right">
                      <span
                        className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold ${oeBadgeClass(
                          s.oe
                        )}`}
                      >
                        {s.oe.toFixed(3)}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600">
                      {s.instab !== null ? s.instab.toFixed(3) : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <div>
            Showing{" "}
            <span className="font-medium text-slate-900">
              {sorted.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}
            </span>{" "}
            to{" "}
            <span className="font-medium text-slate-900">
              {Math.min(currentPage * PAGE_SIZE, sorted.length)}
            </span>{" "}
            of <span className="font-medium text-slate-900">{fmtInt(sorted.length)}</span> stations
            (click any row for details)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-40 hover:bg-slate-100"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="tabular-nums">
              Page {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-40 hover:bg-slate-100"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Station Detail Slide-Over Drawer */}
      {selectedStation && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl border-l border-slate-200 p-6 space-y-6">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-semibold font-mono text-slate-900">
                    {selectedStation.id}
                  </h2>
                  {selectedStation.rank && (
                    <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
                      Priority Rank #{selectedStation.rank}
                    </span>
                  )}
                  <span
                    className={`rounded border px-2 py-0.5 text-xs font-medium ${
                      selectedStation.elig
                        ? "bg-teal-50 text-teal-800 border-teal-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    {selectedStation.elig ? "Eligible" : "Below Threshold"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {selectedStation.catEn} ({selectedStation.cat}) · Grid Cell{" "}
                  <span className="font-mono">{selectedStation.grid}</span> · Capacity Status:{" "}
                  <span className="font-mono">{selectedStation.cap}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStation(null)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close station detail"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Key Station Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">OBSERVED ROWS</div>
                <div className="mt-1 text-base font-semibold text-slate-900">
                  {fmtInt(selectedStation.obs)}
                </div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">EXPECTED ROWS</div>
                <div className="mt-1 text-base font-semibold text-slate-900">
                  {fmtDec(selectedStation.exp, 2)}
                </div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">O/E RATIO</div>
                <div className="mt-1 text-base font-semibold text-teal-800">
                  {selectedStation.oe.toFixed(4)}
                </div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">OBSERVED DAYS</div>
                <div className="mt-1 text-base font-semibold text-slate-900">
                  {selectedStation.days}
                </div>
              </div>
            </div>

            {/* Hardware & Seasonal Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-slate-200 p-4 space-y-2 tabular-nums">
                <div className="font-semibold text-slate-800">Installed Infrastructure</div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Connectors</span>
                  <span className="font-medium text-slate-900">{selectedStation.conn}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Charging Piles</span>
                  <span className="font-medium text-slate-900">{selectedStation.piles}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Installed Power</span>
                  <span className="font-medium text-slate-900">{fmtDec(selectedStation.kw, 1)} kW</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Nominal Connector-Hours</span>
                  <span className="font-medium text-slate-900">{fmtInt(selectedStation.expo)}</span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-4 space-y-2 tabular-nums">
                <div className="font-semibold text-slate-800">
                  Seasonal &amp; Uncertainty Indicators
                  <InfoTooltip text="Block-7 bootstrap and combined parameter+block uncertainty are descriptive model-based indicators, not validated 95% confidence intervals." />
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">January O/E</span>
                  <span className="font-medium text-slate-900">
                    {selectedStation.oeJan !== null ? selectedStation.oeJan.toFixed(4) : "N/A"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">July O/E</span>
                  <span className="font-medium text-slate-900">
                    {selectedStation.oeJul !== null ? selectedStation.oeJul.toFixed(4) : "N/A"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Month Instability |ln(Jul/Jan)|</span>
                  <span className="font-medium text-slate-900">
                    {selectedStation.instab !== null ? selectedStation.instab.toFixed(4) : "N/A"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Combined Indicator Range</span>
                  <span className="font-medium text-slate-900">
                    {selectedStation.loComb.toFixed(3)} – {selectedStation.hiComb.toFixed(3)}
                  </span>
                </div>
              </div>
            </div>

            {/* Daily Observed vs Expected Chart */}
            <div className="rounded-lg border border-slate-200 p-4">
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Daily Observed vs. Expected Activity
                </h3>
                <p className="text-xs text-slate-500">
                  Station-day out-of-fold counts from <span className="font-mono">azure_station_day_oof.parquet</span>
                </p>
              </div>
              {daysLoading && (
                <div className="h-56 flex items-center justify-center text-xs text-slate-500">
                  Loading station daily series...
                </div>
              )}
              {daysError && <div className="text-xs text-red-700">{daysError}</div>}
              {!daysLoading && !daysError && stationDays && (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={stationDays} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis
                        dataKey="d"
                        tickFormatter={(v: string) => v.slice(5)}
                        tick={{ fontSize: 10, fill: "#64748b" }}
                        minTickGap={18}
                      />
                      <YAxis tick={{ fontSize: 10, fill: "#64748b" }} width={36} />
                      <Tooltip
                        contentStyle={{
                          fontSize: "12px",
                          borderRadius: "6px",
                          border: "1px solid #e2e8f0",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Line
                        type="monotone"
                        dataKey="o"
                        name="Observed"
                        stroke="#0f766e"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="e"
                        name="Expected"
                        stroke="#64748b"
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
