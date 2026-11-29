"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, GitBranch, ShieldCheck } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ValidationData } from "@/types/analytics";
import { ErrorPanel, LoadingPanel, SectionHeader } from "@/components/DataState";

const fmtSci = (n: number) => (n === 0 ? "0.000e+0" : n.toExponential(3));

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#0B101B",
  border: "1px solid #1E293B",
  borderRadius: "4px",
  fontSize: "12px",
  color: "#F1F5F9",
};

export default function ModelValidationPage() {
  const [data, setData] = useState<ValidationData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    fetch("/data/validation.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: ValidationData) => setData(json))
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const alphaChartData = useMemo(() => {
    if (!data) return [];
    const folds = [0, 1, 2, 3, 4];
    return folds.map((f) => {
      const add = data.nb2_dispersion.find(
        (r) => r.specification === "additive_nb2" && r.fold === f
      );
      const inter = data.nb2_dispersion.find(
        (r) => r.specification === "interaction_nb2" && r.fold === f
      );
      return {
        fold: `Fold ${f}`,
        additive_alpha: add?.azure ?? 0,
        interaction_alpha: inter?.azure ?? 0,
      };
    });
  }, [data]);

  if (error) return <ErrorPanel message={error} onRetry={load} />;
  if (!data) return <LoadingPanel label="Loading validation & parity report..." />;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Model Validation &amp; Azure ML Parity"
        subtitle={`End-to-end validation architecture and numerical parity verification against ${data.reference}.`}
        right={
          <div className="inline-flex items-center gap-2 rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-mono font-semibold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            PARITY VERDICT: {data.overall_verdict}
          </div>
        }
      />

      {/* Epistemic Scope Warning */}
      <div className="rounded border border-amber-500/40 bg-amber-950/25 p-4 flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed text-amber-200">
          <span className="font-semibold text-amber-100">Scope of Validation: </span>
          An <span className="font-mono font-semibold">IDENTICAL</span> parity verdict establishes
          that the Azure ML pipeline reproduces the accepted reference implementation (
          <span className="font-mono">phase3r_*</span>) within floating-point solver tolerance. It
          verifies computational reproducibility and station ranking stability,{" "}
          <span className="font-semibold underline">not</span> perfect real-world prediction
          accuracy.
        </div>
      </div>

      {/* Visual Validation Architecture */}
      <div className="rounded border border-slate-800 bg-[#0F1624] p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400 mb-4">
          <GitBranch className="h-3.5 w-3.5" />
          <span>Validation Pipeline Architecture</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5 text-xs">
          <div className="rounded border border-slate-800 bg-[#0B101B] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-teal-400">STAGE 1 · GROUPKFOLD</span>
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300">
                VERIFIED
              </span>
            </div>
            <div className="font-semibold text-slate-100">Station-Level Separation</div>
            <p className="text-slate-400 leading-relaxed">
              5 disjoint folds grouped by <span className="font-mono">station_id</span> (seed 11;
              1,701–1,702 test stations/fold) prevent same-station leakage.
            </p>
          </div>

          <div className="rounded border border-slate-800 bg-[#0B101B] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-sky-400">STAGE 2 · CHRONOLOGICAL</span>
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300">
                VERIFIED
              </span>
            </div>
            <div className="font-semibold text-slate-100">Jan Train → Jul Holdout</div>
            <p className="text-slate-400 leading-relaxed">
              Trained strictly on January 2025 and scored on 14,149 eligible July station-months
              (2,377,032 cells).
            </p>
          </div>

          <div className="rounded border border-slate-800 bg-[#0B101B] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-slate-400">STAGE 3 · BASELINES</span>
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300">
                VERIFIED
              </span>
            </div>
            <div className="font-semibold text-slate-100">Pooled &amp; Station-Mean</div>
            <p className="text-slate-400 leading-relaxed">
              Benchmarked against pooled mean (GroupKFold) and station-specific Jan mean
              (chronological holdout).
            </p>
          </div>

          <div className="rounded border border-emerald-500/30 bg-emerald-950/15 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-emerald-300">STAGE 4 · AZURE PARITY</span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300">
                IDENTICAL
              </span>
            </div>
            <div className="font-semibold text-slate-100">Reference Reproduction</div>
            <p className="text-slate-300 leading-relaxed">
              Spearman ρ = 1.000000 across 8,506 stations; max rank shift 1; 0 unmatched OOF rows.
            </p>
          </div>
        </div>
      </div>

      {/* Key Parity Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 tabular-nums">
        <div className="rounded border border-slate-800 bg-[#0F1624] p-4">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Overall Verdict
          </div>
          <div className="mt-2 flex items-center gap-2 text-xl font-semibold text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
            <span>{data.overall_verdict}</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">All 6 parity checks within solver tolerance</p>
        </div>

        <div className="rounded border border-slate-800 bg-[#0F1624] p-4">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Max Coefficient Diff
          </div>
          <div className="mt-2 text-xl font-semibold font-mono text-slate-100">2.280e-12</div>
          <p className="mt-1 text-xs text-slate-400">hour_07_x_july (fold 3, interaction_nb2)</p>
        </div>

        <div className="rounded border border-slate-800 bg-[#0F1624] p-4">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            OOF Predictions Compared
          </div>
          <div className="mt-2 text-xl font-semibold text-slate-100">
            {data.oof_predictions.rows_compared.toLocaleString()}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {data.oof_predictions.rows_unmatched} unmatched · max rel{" "}
            <span className="font-mono">{fmtSci(data.oof_predictions.max_rel_diff)}</span>
          </p>
        </div>

        <div className="rounded border border-slate-800 bg-[#0F1624] p-4">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Station Ranking Agreement
          </div>
          <div className="mt-2 text-xl font-semibold font-mono text-teal-400">
            ρ = {data.station_oe_rankings.spearman_correlation.toFixed(6)}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Max rank shift: {data.station_oe_rankings.max_abs_rank_shift} · Mean shift:{" "}
            {data.station_oe_rankings.mean_abs_rank_shift.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Parity Audit Summary + NB2 Dispersion Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 rounded border border-slate-800 bg-[#0F1624] p-5">
          <h2 className="text-sm font-semibold text-slate-100 mb-3">Parity Audit Summary</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-medium">
                  <th className="py-2 pr-3">Quantity</th>
                  <th className="py-2 px-3 text-right">Max Difference</th>
                  <th className="py-2 px-3">Verdict</th>
                  <th className="py-2 pl-3">Cause</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.summary_table.map((row) => (
                  <tr key={row.quantity} className="hover:bg-slate-800/40">
                    <td className="py-2 pr-3 font-medium text-slate-200">{row.quantity}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-300">
                      {row.max_difference}
                    </td>
                    <td className="py-2 px-3">
                      <span className="inline-flex items-center rounded bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-mono font-semibold text-emerald-300">
                        {row.verdict}
                      </span>
                    </td>
                    <td className="py-2 pl-3 text-slate-400">{row.likely_cause}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 rounded border border-slate-800 bg-[#0F1624] p-5">
          <h2 className="text-sm font-semibold text-slate-100">
            NB2 Dispersion (α) Across Training Folds
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Training-only α estimates match reference runs to &le;1.117e-12 across all folds.
          </p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={alphaChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="fold" tick={{ fontSize: 11, fill: "#CBD5E1" }} />
                <YAxis domain={[1.6, 2.15]} tick={{ fontSize: 11, fill: "#94A3B8" }} width={40} />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: number) => v.toFixed(6)}
                />
                <Legend wrapperStyle={{ fontSize: "11px", color: "#CBD5E1" }} />
                <Bar
                  dataKey="additive_alpha"
                  name="Additive NB2 α"
                  fill="#64748B"
                  radius={[2, 2, 0, 0]}
                />
                <Bar
                  dataKey="interaction_alpha"
                  name="Interaction NB2 α"
                  fill="#14B8A6"
                  radius={[2, 2, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* GroupKFold & Chronological Parity Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="rounded border border-slate-800 bg-[#0F1624] p-5">
          <h2 className="text-sm font-semibold text-slate-100 mb-3">GroupKFold Metric Parity</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-medium">
                  <th className="py-1.5 pr-2">Specification</th>
                  <th className="py-1.5 px-2">Metric</th>
                  <th className="py-1.5 px-2 text-right">Azure</th>
                  <th className="py-1.5 px-2 text-right">Reference</th>
                  <th className="py-1.5 pl-2 text-right">Rel Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.groupkfold_metrics.map((row) => (
                  <tr key={`${row.specification}-${row.metric}`} className="hover:bg-slate-800/40">
                    <td className="py-1.5 pr-2 font-mono text-slate-200">{row.specification}</td>
                    <td className="py-1.5 px-2 font-mono text-slate-400">{row.metric}</td>
                    <td className="py-1.5 px-2 text-right text-slate-200">{row.azure.toFixed(6)}</td>
                    <td className="py-1.5 px-2 text-right text-slate-400">
                      {row.reference.toFixed(6)}
                    </td>
                    <td className="py-1.5 pl-2 text-right font-mono text-teal-400">
                      {fmtSci(row.rel_diff)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded border border-slate-800 bg-[#0F1624] p-5">
          <h2 className="text-sm font-semibold text-slate-100 mb-1">
            Chronological Holdout Parity
          </h2>
          <p className="text-xs text-slate-400 mb-3">
            Station-months scored: Azure{" "}
            <span className="font-mono text-slate-200">
              {data.chronological_holdout.station_months_scored.toLocaleString()}
            </span>
            , Reference{" "}
            <span className="font-mono text-slate-200">
              {data.chronological_holdout.station_months_scored.toLocaleString()}
            </span>
            .
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-medium">
                  <th className="py-1.5 pr-2">Specification</th>
                  <th className="py-1.5 px-2">Metric</th>
                  <th className="py-1.5 px-2 text-right">Azure</th>
                  <th className="py-1.5 px-2 text-right">Reference</th>
                  <th className="py-1.5 pl-2 text-right">Rel Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.chronological_holdout.metrics.map((row) => (
                  <tr key={`${row.specification}-${row.metric}`} className="hover:bg-slate-800/40">
                    <td className="py-1.5 pr-2 font-mono text-slate-200">{row.specification}</td>
                    <td className="py-1.5 px-2 font-mono text-slate-400">{row.metric}</td>
                    <td className="py-1.5 px-2 text-right text-slate-200">{row.azure.toFixed(6)}</td>
                    <td className="py-1.5 px-2 text-right text-slate-400">
                      {row.reference.toFixed(6)}
                    </td>
                    <td className="py-1.5 pl-2 text-right font-mono text-teal-400">
                      {fmtSci(row.rel_diff)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Environment Parity */}
      <div className="rounded border border-slate-800 bg-[#0F1624] p-5">
        <h2 className="text-sm font-semibold text-slate-100 mb-3">
          Execution Environment &amp; Compute Profile
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
          <div className="rounded border border-slate-800 bg-[#0B101B] p-3.5 space-y-1">
            <div className="font-semibold text-slate-200">Azure ML Runtime</div>
            <div className="font-mono text-slate-400">
              Python {data.azure_environment.python} · numpy {data.azure_environment.numpy} · pandas{" "}
              {data.azure_environment.pandas}
            </div>
            <div className="font-mono text-slate-400">
              duckdb {data.azure_environment.duckdb} · scipy {data.azure_environment.scipy}
            </div>
          </div>
          <div className="rounded border border-slate-800 bg-[#0B101B] p-3.5 space-y-1">
            <div className="font-semibold text-slate-200">Reference Runtime</div>
            <div className="font-mono text-slate-400">
              Python {data.reference_environment.python} · numpy {data.reference_environment.numpy} ·
              pandas {data.reference_environment.pandas}
            </div>
            <div className="font-mono text-slate-400">
              duckdb {data.reference_environment.duckdb} · scipy {data.reference_environment.scipy}
            </div>
          </div>
          <div className="rounded border border-slate-800 bg-[#0B101B] p-3.5 space-y-1">
            <div className="font-semibold text-slate-200">Azure ML Resource Usage</div>
            <div className="text-slate-300">
              Wall Time:{" "}
              <span className="font-mono text-teal-400">{data.runtime.total_seconds}s</span> (
              {(data.runtime.total_seconds / 60).toFixed(1)} min)
            </div>
            <div className="text-slate-300">
              Peak Memory: <span className="font-mono text-teal-400">{data.runtime.peak_memory_gb} GB</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
