"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ModelsData } from "@/types/analytics";
import { ErrorPanel, InfoTooltip, LoadingPanel, SectionHeader } from "@/components/DataState";

type MetricKey = "mae" | "rmse" | "mean_poisson_deviance";

const METRIC_INFO: Record<
  MetricKey,
  { label: string; short: string; description: string }
> = {
  mae: {
    label: "Mean Absolute Error (MAE)",
    short: "MAE",
    description:
      "Average absolute difference |y - μ| per station-day-hour cell. Directly interpretable in transaction counts; less sensitive to extreme high-volume outliers than RMSE.",
  },
  rmse: {
    label: "Root Mean Squared Error (RMSE)",
    short: "RMSE",
    description:
      "Square root of the mean squared error √mean((y - μ)²). Penalizes large prediction errors more heavily, making it sensitive to peak-hour high-traffic stations.",
  },
  mean_poisson_deviance: {
    label: "Mean Poisson Deviance",
    short: "Mean Poisson Deviance",
    description:
      "Proper scoring rule for non-negative count data: 2·mean(y·ln(y/μ) - (y - μ)). Evaluates proportional calibration across low-count and high-count regimes.",
  },
};

export default function ModelPerformancePage() {
  const [data, setData] = useState<ModelsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<MetricKey>("mean_poisson_deviance");
  const [coefFilter, setCoefFilter] = useState("");

  const load = useCallback(() => {
    setError(null);
    fetch("/data/models.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: ModelsData) => setData(json))
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const comparisonChartData = useMemo(() => {
    if (!data) return [];
    const gk = data.groupkfold;
    const ch = data.chronological;
    return [
      {
        spec: "Additive NB2",
        groupkfold: gk.additive_nb2.mean_across_folds[selectedMetric],
        chronological: ch.additive_nb2[selectedMetric],
      },
      {
        spec: "Interaction NB2",
        groupkfold: gk.interaction_nb2.mean_across_folds[selectedMetric],
        chronological: ch.interaction_nb2[selectedMetric],
      },
      {
        spec: "Interaction Poisson",
        groupkfold: gk.interaction_poisson.mean_across_folds[selectedMetric],
        chronological: ch.interaction_poisson[selectedMetric],
      },
    ];
  }, [data, selectedMetric]);

  const foldChartData = useMemo(() => {
    if (!data) return [];
    return [0, 1, 2, 3, 4].map((foldIdx) => ({
      fold: `Fold ${foldIdx}`,
      additive_nb2: data.groupkfold.additive_nb2.per_fold[foldIdx].model[selectedMetric],
      interaction_nb2: data.groupkfold.interaction_nb2.per_fold[foldIdx].model[selectedMetric],
      interaction_poisson:
        data.groupkfold.interaction_poisson.per_fold[foldIdx].model[selectedMetric],
      pooled_baseline:
        data.groupkfold.interaction_nb2.per_fold[foldIdx].pooled_baseline[selectedMetric],
    }));
  }, [data, selectedMetric]);

  const filteredCoefs = useMemo(() => {
    if (!data) return [];
    const q = coefFilter.trim().toLowerCase();
    if (!q) return data.full_sample_coefficients;
    return data.full_sample_coefficients.filter((c) => c.term.toLowerCase().includes(q));
  }, [data, coefFilter]);

  if (error) return <ErrorPanel message={error} onRetry={load} />;
  if (!data) return <LoadingPanel label="Loading model performance metrics..." />;

  const { groupkfold, chronological, diagnostics, exposure_offset_test, oof_summary } = data;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Model Performance"
        subtitle="Comparative evaluation of Additive NB2, Interaction NB2, and Interaction Poisson across 5-fold GroupKFold and chronological holdout."
        right={
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
            {(["mean_poisson_deviance", "mae", "rmse"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMetric(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  selectedMetric === m
                    ? "bg-teal-700 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {METRIC_INFO[m].short}
              </button>
            ))}
          </div>
        }
      />

      {/* Metric Definitions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(Object.keys(METRIC_INFO) as MetricKey[]).map((key) => {
          const info = METRIC_INFO[key];
          const active = selectedMetric === key;
          return (
            <div
              key={key}
              onClick={() => setSelectedMetric(key)}
              className={`cursor-pointer rounded-lg border p-4 transition-colors ${
                active
                  ? "border-teal-300 bg-teal-50/40"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="text-xs font-semibold text-slate-900">{info.label}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{info.description}</p>
            </div>
          );
        })}
      </div>

      {/* Summary Comparison Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              5-Fold GroupKFold Cross-Validation (Unseen Stations)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mean across 5 station-grouped folds (seed 11). Evaluates generalization to stations excluded from training.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-3">Specification</th>
                  <th className="py-2 px-3 text-right">MAE</th>
                  <th className="py-2 px-3 text-right">RMSE</th>
                  <th className="py-2 px-3 text-right">Poisson Deviance</th>
                  <th className="py-2 pl-3 text-right">Mean α</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                <tr className="text-slate-500">
                  <td className="py-2 pr-3">Pooled Baseline</td>
                  <td className="py-2 px-3 text-right">
                    {groupkfold.additive_nb2.baseline_mean_across_folds.mae.toFixed(4)}
                  </td>
                  <td className="py-2 px-3 text-right">
                    {groupkfold.additive_nb2.baseline_mean_across_folds.rmse.toFixed(4)}
                  </td>
                  <td className="py-2 px-3 text-right">
                    {groupkfold.additive_nb2.baseline_mean_across_folds.mean_poisson_deviance.toFixed(4)}
                  </td>
                  <td className="py-2 pl-3 text-right">—</td>
                </tr>
                {(
                  [
                    ["Additive NB2", groupkfold.additive_nb2],
                    ["Interaction NB2", groupkfold.interaction_nb2],
                    ["Interaction Poisson", groupkfold.interaction_poisson],
                  ] as const
                ).map(([name, spec]) => {
                  const alphas = spec.alpha_by_fold.filter((a): a is number => a !== null);
                  const meanAlpha =
                    alphas.length > 0
                      ? (alphas.reduce((s, v) => s + v, 0) / alphas.length).toFixed(4)
                      : "—";
                  return (
                    <tr key={name} className="hover:bg-slate-50">
                      <td className="py-2 pr-3 font-medium text-slate-900">{name}</td>
                      <td className="py-2 px-3 text-right">{spec.mean_across_folds.mae.toFixed(4)}</td>
                      <td className="py-2 px-3 text-right">{spec.mean_across_folds.rmse.toFixed(4)}</td>
                      <td className="py-2 px-3 text-right font-medium text-teal-800">
                        {spec.mean_across_folds.mean_poisson_deviance.toFixed(4)}
                      </td>
                      <td className="py-2 pl-3 text-right">{meanAlpha}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Chronological Holdout (14,149 Station-Months · 2,377,032 Cells)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Trained on January 2025, evaluated on July 2025. Station-mean baseline uses each station&apos;s own Jan history.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-3">Specification</th>
                  <th className="py-2 px-3 text-right">MAE</th>
                  <th className="py-2 px-3 text-right">RMSE</th>
                  <th className="py-2 px-3 text-right">Poisson Deviance</th>
                  <th className="py-2 pl-3 text-right">Train α</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                <tr className="text-slate-600 bg-slate-50/70">
                  <td className="py-2 pr-3 font-medium">
                    Baseline (Station Mean)
                    <InfoTooltip text="Uses each station's own January mean, which captures station-specific unobserved effects that covariate-only models intentionally omit for O/E benchmarking." />
                  </td>
                  <td className="py-2 px-3 text-right">
                    {chronological.baseline_station_mean.mae.toFixed(4)}
                  </td>
                  <td className="py-2 px-3 text-right">
                    {chronological.baseline_station_mean.rmse.toFixed(4)}
                  </td>
                  <td className="py-2 px-3 text-right">
                    {chronological.baseline_station_mean.mean_poisson_deviance.toFixed(4)}
                  </td>
                  <td className="py-2 pl-3 text-right">—</td>
                </tr>
                {(
                  [
                    ["Additive NB2", chronological.additive_nb2],
                    ["Interaction NB2", chronological.interaction_nb2],
                    ["Interaction Poisson", chronological.interaction_poisson],
                  ] as const
                ).map(([name, spec]) => (
                  <tr key={name} className="hover:bg-slate-50">
                    <td className="py-2 pr-3 font-medium text-slate-900">{name}</td>
                    <td className="py-2 px-3 text-right">{spec.mae.toFixed(4)}</td>
                    <td className="py-2 px-3 text-right">{spec.rmse.toFixed(4)}</td>
                    <td className="py-2 px-3 text-right font-medium text-teal-800">
                      {spec.mean_poisson_deviance.toFixed(4)}
                    </td>
                    <td className="py-2 pl-3 text-right">
                      {spec.alpha_training_only !== null
                        ? spec.alpha_training_only.toFixed(4)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Charts: Model Comparison & Fold Stability */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            {METRIC_INFO[selectedMetric].label} by Specification
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Lower is better. Adding hour × July interactions improves both NB2 and Poisson over the additive model.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonChartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="spec" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} width={44} />
                <Tooltip
                  contentStyle={{ fontSize: "12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}
                  formatter={(v: number) => v.toFixed(4)}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="groupkfold" name="5-Fold GroupKFold" fill="#0f766e" radius={[3, 3, 0, 0]} />
                <Bar dataKey="chronological" name="Chronological Holdout" fill="#0369a1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Fold-by-Fold GroupKFold {METRIC_INFO[selectedMetric].short} (Folds 0–4)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Consistent margin over the pooled baseline across all five station-clustered folds.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={foldChartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="fold" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} width={44} domain={["auto", "auto"]} />
                <Tooltip
                  contentStyle={{ fontSize: "12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}
                  formatter={(v: number) => v.toFixed(4)}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line type="monotone" dataKey="additive_nb2" name="Additive NB2" stroke="#64748b" strokeWidth={2} />
                <Line type="monotone" dataKey="interaction_nb2" name="Interaction NB2" stroke="#0f766e" strokeWidth={2} />
                <Line type="monotone" dataKey="interaction_poisson" name="Interaction Poisson" stroke="#0369a1" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Overdispersion, Calibration & Exposure Diagnostics */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Why Interaction NB2 Is Selected for O/E Benchmarking
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Although Interaction Poisson has slightly lower point-error metrics, count data exhibit strong overdispersion and excess zeros.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2 pr-2">Diagnostic (Full Sample)</th>
                  <th className="py-2 px-2 text-right">Poisson</th>
                  <th className="py-2 pl-2 text-right">NB2 (α = {diagnostics.alpha_full_sample.toFixed(3)})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 pr-2 text-slate-700">Log-Likelihood</td>
                  <td className="py-2 px-2 text-right">{Math.round(diagnostics.poisson.loglik).toLocaleString()}</td>
                  <td className="py-2 pl-2 text-right font-medium text-teal-800">
                    {Math.round(diagnostics.nb2.loglik).toLocaleString()}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 text-slate-700">Pearson χ² / df</td>
                  <td className="py-2 px-2 text-right">{diagnostics.poisson.pearson_chi2_over_df.toFixed(3)}</td>
                  <td className="py-2 pl-2 text-right font-medium text-teal-800">
                    {diagnostics.nb2.pearson_chi2_over_df.toFixed(3)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 text-slate-700">
                    Predicted Zero Share (Obs: {(diagnostics.observed_zero_share * 100).toFixed(2)}%)
                  </td>
                  <td className="py-2 px-2 text-right">
                    {(diagnostics.poisson.predicted_zero_share * 100).toFixed(2)}%
                  </td>
                  <td className="py-2 pl-2 text-right font-medium text-teal-800">
                    {(diagnostics.nb2.predicted_zero_share * 100).toFixed(2)}%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="rounded-md bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
            <div>
              <span className="font-semibold text-slate-800">Exposure Offset Test: </span>
              Free γ = {exposure_offset_test.gamma.toFixed(4)} (95% CI{" "}
              {exposure_offset_test.ci95[0].toFixed(3)}–{exposure_offset_test.ci95[1].toFixed(3)}).
              Offset γ = 1 is retained because station O/E Spearman correlation is{" "}
              <span className="font-mono font-medium">{exposure_offset_test.station_oe_rank_correlation_spearman.toFixed(4)}</span>.
            </div>
          </div>
        </div>

        <div className="xl:col-span-7 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Out-of-Fold Calibration by Predicted Decile (Interaction NB2)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Mean observed vs. mean predicted count per cell across 10 frequency-weighted deciles of μ (10,526,856 cells).
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={oof_summary.interaction_nb2.calibration_deciles}
                margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="decile"
                  tickFormatter={(d: number) => `D${d}`}
                  tick={{ fontSize: 11, fill: "#475569" }}
                />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} width={40} />
                <Tooltip
                  contentStyle={{ fontSize: "12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}
                  formatter={(v: number) => v.toFixed(4)}
                  labelFormatter={(d: number) => `Predicted Decile ${d}`}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="mean_observed" name="Mean Observed" fill="#0f766e" radius={[3, 3, 0, 0]} />
                <Bar dataKey="mean_predicted" name="Mean Predicted" fill="#94a3b8" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full-Sample Coefficients Table */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Full-Sample Interaction NB2 Coefficients (68 Terms)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cluster-robust standard errors and cross-fold parameter range from{" "}
              <span className="font-mono">azure_full_sample_coefficients.csv</span>.
            </p>
          </div>
          <input
            type="text"
            value={coefFilter}
            onChange={(e) => setCoefFilter(e.target.value)}
            placeholder="Filter terms (e.g. site_, hour_, july)"
            className="w-full sm:w-64 rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
          />
        </div>
        <div className="max-h-96 overflow-y-auto border border-slate-200 rounded-md">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="py-2 px-3">Term</th>
                <th className="py-2 px-3 text-right">Coefficient</th>
                <th className="py-2 px-3 text-right">Cluster-Robust SE</th>
                <th className="py-2 px-3 text-right">5-Fold Min</th>
                <th className="py-2 px-3 text-right">5-Fold Max</th>
                <th className="py-2 px-3 text-right">5-Fold SD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {filteredCoefs.map((c) => (
                <tr key={c.term} className="hover:bg-slate-50">
                  <td className="py-1.5 px-3 font-mono text-slate-800">{c.term}</td>
                  <td className="py-1.5 px-3 text-right font-medium text-slate-900">
                    {c.coefficient.toFixed(4)}
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-600">
                    {c.se_cluster_robust.toFixed(4)}
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-500">{c.fold_min.toFixed(4)}</td>
                  <td className="py-1.5 px-3 text-right text-slate-500">{c.fold_max.toFixed(4)}</td>
                  <td className="py-1.5 px-3 text-right text-slate-500">{c.fold_sd.toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
