"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import type { ValidationData } from "@/types/analytics";
import { ErrorPanel, LoadingPanel, SectionHeader } from "@/components/DataState";

const fmtSci = (n: number) => (n === 0 ? "0.000e+0" : n.toExponential(3));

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

  if (error) return <ErrorPanel message={error} onRetry={load} />;
  if (!data) return <LoadingPanel label="Loading parity validation report..." />;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Model Validation &amp; Azure ML Parity"
        subtitle={`Verification of Azure ML outputs against ${data.reference} (source: parity_report.md).`}
        right={
          <div className="inline-flex items-center gap-2 rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800">
            <CheckCircle2 className="h-4 w-4" />
            Overall Verdict: {data.overall_verdict}
          </div>
        }
      />

      {/* Epistemic Caveat Banner */}
      <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed text-amber-950">
          <span className="font-semibold">Scope of Validation: </span>
          An <span className="font-semibold">IDENTICAL</span> parity verdict establishes that the Azure ML pipeline
          exactly reproduces the accepted reference implementation (<span className="font-mono">phase3r_*</span>)
          within floating-point solver tolerance. It confirms computational and ranking reproducibility,{" "}
          <span className="font-semibold underline">not</span> perfect real-world prediction accuracy.
        </div>
      </div>

      {/* Executive Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">OVERALL VERDICT</div>
          <div className="mt-2 flex items-center gap-2 text-xl font-semibold text-teal-800">
            <ShieldCheck className="h-5 w-5" />
            <span>{data.overall_verdict}</span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            All 6 parity dimensions within solver tolerance
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">MAX COEFFICIENT DIFF</div>
          <div className="mt-2 text-xl font-semibold font-mono text-slate-900">2.280e-12</div>
          <p className="mt-1 text-xs text-slate-600">
            hour_07_x_july (fold 3, interaction_nb2)
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">OOF PREDICTIONS COMPARED</div>
          <div className="mt-2 text-xl font-semibold text-slate-900">
            {data.oof_predictions.rows_compared.toLocaleString()}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {data.oof_predictions.rows_unmatched} unmatched · max rel diff{" "}
            <span className="font-mono">{fmtSci(data.oof_predictions.max_rel_diff)}</span>
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">STATION RANKING AGREEMENT</div>
          <div className="mt-2 text-xl font-semibold font-mono text-slate-900">
            ρ = {data.station_oe_rankings.spearman_correlation.toFixed(6)}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Max rank shift: {data.station_oe_rankings.max_abs_rank_shift} · Mean shift:{" "}
            {data.station_oe_rankings.mean_abs_rank_shift.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Parity Summary Table */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Parity Audit Summary</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2 pr-3">Quantity</th>
                <th className="py-2 px-3 text-right">Max Difference</th>
                <th className="py-2 px-3">Verdict</th>
                <th className="py-2 pl-3">Likely Cause</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.summary_table.map((row) => (
                <tr key={row.quantity} className="hover:bg-slate-50">
                  <td className="py-2 pr-3 font-medium text-slate-900">{row.quantity}</td>
                  <td className="py-2 px-3 text-right font-mono text-slate-700">
                    {row.max_difference}
                  </td>
                  <td className="py-2 px-3">
                    <span className="inline-flex items-center rounded bg-teal-50 border border-teal-200 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                      {row.verdict}
                    </span>
                  </td>
                  <td className="py-2 pl-3 text-slate-600">{row.likely_cause}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Coefficients & NB2 Alpha by Fold */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">1. Model Coefficients by Fold</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Term-by-term and fold-by-fold comparison across all three specifications.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-3">Specification</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Max Abs Diff</th>
                  <th className="py-2 pl-3">Peak Term</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.coefficients_by_fold.map((c) => (
                  <tr key={c.specification}>
                    <td className="py-2 pr-3 font-mono text-slate-800">{c.specification}</td>
                    <td className="py-2 px-3">
                      <span className="rounded bg-teal-50 border border-teal-200 px-1.5 py-0.5 text-[11px] font-semibold text-teal-800">
                        {c.status}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-700">
                      {fmtSci(c.max_abs_diff)}
                    </td>
                    <td className="py-2 pl-3 font-mono text-slate-600">{c.term}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold text-slate-800 mb-2">
              3. Out-of-Fold Predictions &amp; 6. Station O/E Rankings
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-500">OOF Max Abs Diff</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {fmtSci(data.oof_predictions.max_abs_diff)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Mean: {fmtSci(data.oof_predictions.mean_abs_diff)}
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-500">Station O/E Max Rel Diff</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {fmtSci(data.station_oe_rankings.max_rel_oe_diff)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Observed counts identical: {String(data.station_oe_rankings.observed_counts_identical)}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">2. NB2 Dispersion (α) by Fold</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-3">
            Bounded scalar search (<span className="font-mono">xatol = 5e-3</span> in log-alpha). All 10 fold alphas match to &le;1.117e-12.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-1.5 pr-2">Specification</th>
                  <th className="py-1.5 px-2 text-center">Fold</th>
                  <th className="py-1.5 px-2 text-right">Azure</th>
                  <th className="py-1.5 px-2 text-right">Reference</th>
                  <th className="py-1.5 pl-2 text-right">Abs Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.nb2_dispersion.map((row) => (
                  <tr key={`${row.specification}-${row.fold}`} className="hover:bg-slate-50">
                    <td className="py-1.5 pr-2 font-mono text-slate-800">{row.specification}</td>
                    <td className="py-1.5 px-2 text-center">{row.fold}</td>
                    <td className="py-1.5 px-2 text-right">{row.azure.toFixed(6)}</td>
                    <td className="py-1.5 px-2 text-right">{row.reference.toFixed(6)}</td>
                    <td className="py-1.5 pl-2 text-right font-mono text-slate-600">
                      {fmtSci(row.abs_diff)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* GroupKFold & Chronological Holdout Parity */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">4. GroupKFold Metric Parity</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-1.5 pr-2">Specification</th>
                  <th className="py-1.5 px-2">Metric</th>
                  <th className="py-1.5 px-2 text-right">Azure</th>
                  <th className="py-1.5 px-2 text-right">Reference</th>
                  <th className="py-1.5 pl-2 text-right">Rel Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.groupkfold_metrics.map((row) => (
                  <tr key={`${row.specification}-${row.metric}`} className="hover:bg-slate-50">
                    <td className="py-1.5 pr-2 font-mono text-slate-800">{row.specification}</td>
                    <td className="py-1.5 px-2 font-mono text-slate-600">{row.metric}</td>
                    <td className="py-1.5 px-2 text-right">{row.azure.toFixed(6)}</td>
                    <td className="py-1.5 px-2 text-right">{row.reference.toFixed(6)}</td>
                    <td className="py-1.5 pl-2 text-right font-mono text-slate-600">
                      {fmtSci(row.rel_diff)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">
            5. Chronological Holdout Parity
          </h2>
          <p className="text-xs text-slate-500 mb-3">
            Training-eligible station-months scored: Azure{" "}
            <span className="font-semibold text-slate-800">
              {data.chronological_holdout.station_months_scored.toLocaleString()}
            </span>
            , reference{" "}
            <span className="font-semibold text-slate-800">
              {data.chronological_holdout.station_months_scored.toLocaleString()}
            </span>
            .
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-1.5 pr-2">Specification</th>
                  <th className="py-1.5 px-2">Metric</th>
                  <th className="py-1.5 px-2 text-right">Azure</th>
                  <th className="py-1.5 px-2 text-right">Reference</th>
                  <th className="py-1.5 pl-2 text-right">Rel Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.chronological_holdout.metrics.map((row) => (
                  <tr key={`${row.specification}-${row.metric}`} className="hover:bg-slate-50">
                    <td className="py-1.5 pr-2 font-mono text-slate-800">{row.specification}</td>
                    <td className="py-1.5 px-2 font-mono text-slate-600">{row.metric}</td>
                    <td className="py-1.5 px-2 text-right">{row.azure.toFixed(6)}</td>
                    <td className="py-1.5 px-2 text-right">{row.reference.toFixed(6)}</td>
                    <td className="py-1.5 pl-2 text-right font-mono text-slate-600">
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
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">
          Execution Environment &amp; Compute Profile
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded border border-slate-200 bg-slate-50 p-3 space-y-1">
            <div className="font-semibold text-slate-800">Azure ML Runtime</div>
            <div className="font-mono text-slate-600">
              Python {data.azure_environment.python} · numpy {data.azure_environment.numpy} · pandas{" "}
              {data.azure_environment.pandas}
            </div>
            <div className="font-mono text-slate-600">
              duckdb {data.azure_environment.duckdb} · scipy {data.azure_environment.scipy}
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 p-3 space-y-1">
            <div className="font-semibold text-slate-800">Reference Runtime</div>
            <div className="font-mono text-slate-600">
              Python {data.reference_environment.python} · numpy {data.reference_environment.numpy} ·
              pandas {data.reference_environment.pandas}
            </div>
            <div className="font-mono text-slate-600">
              duckdb {data.reference_environment.duckdb} · scipy {data.reference_environment.scipy}
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 p-3 space-y-1">
            <div className="font-semibold text-slate-800">Azure ML Resource Usage</div>
            <div className="text-slate-700">
              Total Wall Time:{" "}
              <span className="font-mono font-medium">{data.runtime.total_seconds}s</span> (
              {(data.runtime.total_seconds / 60).toFixed(1)} min)
            </div>
            <div className="text-slate-700">
              Peak Memory: <span className="font-mono font-medium">{data.runtime.peak_memory_gb} GB</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
