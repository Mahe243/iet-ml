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

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#0B101B",
  border: "1px solid #1E293B",
  borderRadius: "4px",
  fontSize: "12px",
  color: "#F1F5F9",
};

const METRIC_INFO: Record<MetricKey, { label: string; short: string; description: string }> = {
  mae: {
    label: "Mean Absolute Error (MAE)",
    short: "MAE",
    description:
      "Average absolute difference |y − μ| per station-day-hour cell. Directly interpretable in transaction counts.",
  },
  rmse: {
    label: "Root Mean Squared Error (RMSE)",
    short: "RMSE",
    description:
      "Square root of mean squared error √mean((y − μ)²). Penalizes large errors at high-volume stations more heavily.",
  },
  mean_poisson_deviance: {
    label: "Mean Poisson Deviance",
    short: "Mean Poisson Deviance",
    description:
      "Proper scoring rule for count data: 2·mean(y·ln(y/μ) − (y − μ)). Evaluates proportional calibration across low- and high-count regimes.",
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
    }));
  }, [data, selectedMetric]);

  const filteredCoefs = useMemo(() => {
    if (!data) return [];
    const q = coefFilter.trim().toLowerCase();
    if (!q) return data.full_sample_coefficients;
    return data.full_sample_coefficients.filter((c) => c.term.toLowerCase().includes(q));
  }, [data, coefFilter]);

  if (error) return <ErrorPanel message={error} onRetry={load} />;
  if (!data) return <LoadingPanel label="Loading model evaluation metrics..." />;

  const { groupkfold, chronological, diagnostics, exposure_offset_test, oof_summary } = data;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Model Performance"
        subtitle="Evaluation of Additive Negative Binomial, Interaction Negative Binomial, and Interaction Poisson across GroupKFold and Chronological Holdout."
        right={
          <div className="inline-flex rounded border border-slate-700 bg-[#0B101B] p-0.5">
            {(["mean_poisson_deviance", "mae", "rmse"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMetric(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors ${
                  selectedMetric === m
                    ? "bg-teal-500/20 text-teal-300 border border-teal-500/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                {METRIC_INFO[m].short}
              </button>
            ))}
          </div>
        }
      />

      {/* Metric Definitions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {(Object.keys(METRIC_INFO) as MetricKey[]).map((key) => {
          const info = METRIC_INFO[key];
          const active = selectedMetric === key;
          return (
            <div
              key={key}
              onClick={() => setSelectedMetric(key)}
              className={`cursor-pointer rounded border p-4 transition-colors ${
                active
                  ? "border-teal-500/50 bg-teal-500/10"
                  : "border-slate-800 bg-[#0F1624] hover:border-slate-700"
              }`}
            >
              <div className="text-xs font-semibold text-slate-100">{info.label}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{info.description}</p>
            </div>
          );
        })}
      </div>

      {/* Separated Evaluation Regimes: GroupKFold vs Chronological Holdout */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="rounded border border-slate-800 bg-[#0F1624] p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-teal-400">
                REGIME A · UNSEEN STATIONS
              </span>
              <h2 className="text-sm font-semibold text-slate-100 mt-0.5">
                5-Fold GroupKFold Cross-Validation
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Grouped by <span className="font-mono">station_id</span> (seed 11). Tests
                generalization to stations excluded from training.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-medium">
                  <th className="py-2 pr-3">Model Specification</th>
                  <th className="py-2 px-3 text-right">MAE</th>
                  <th className="py-2 px-3 text-right">RMSE</th>
                  <th className="py-2 px-3 text-right">Poisson Dev.</th>
                  <th className="py-2 pl-3 text-right">Mean α</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums">
                <tr className="text-slate-400">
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
                    ["Additive Negative Binomial", groupkfold.additive_nb2],
                    ["Interaction Negative Binomial", groupkfold.interaction_nb2],
                    ["Interaction Poisson", groupkfold.interaction_poisson],
                  ] as const
                ).map(([name, spec]) => {
                  const alphas = spec.alpha_by_fold.filter((a): a is number => a !== null);
                  const meanAlpha =
                    alphas.length > 0
                      ? (alphas.reduce((s, v) => s + v, 0) / alphas.length).toFixed(4)
                      : "—";
                  return (
                    <tr key={name} className="hover:bg-slate-800/40">
                      <td className="py-2 pr-3 font-medium text-slate-100">{name}</td>
                      <td className="py-2 px-3 text-right text-slate-300">
                        {spec.mean_across_folds.mae.toFixed(4)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-300">
                        {spec.mean_across_folds.rmse.toFixed(4)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-teal-400">
                        {spec.mean_across_folds.mean_poisson_deviance.toFixed(4)}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono text-slate-400">{meanAlpha}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded border border-slate-800 bg-[#0F1624] p-5">
          <div className="mb-3">
            <span className="text-[10px] font-mono uppercase tracking-wider text-sky-400">
              REGIME B · TEMPORAL HOLDOUT
            </span>
            <h2 className="text-sm font-semibold text-slate-100 mt-0.5">
              Chronological Holdout (Jan Train → Jul Test)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Evaluated on {chronological.test_station_months.toLocaleString()} station-months (
              {chronological.interaction_nb2.cells.toLocaleString()} cells).
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-medium">
                  <th className="py-2 pr-3">Model Specification</th>
                  <th className="py-2 px-3 text-right">MAE</th>
                  <th className="py-2 px-3 text-right">RMSE</th>
                  <th className="py-2 px-3 text-right">Poisson Dev.</th>
                  <th className="py-2 pl-3 text-right">Train α</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums">
                <tr className="text-slate-300 bg-slate-800/30">
                  <td className="py-2 pr-3 font-medium">
                    Baseline (Station Mean)
                    <InfoTooltip text="Uses each station's own January mean. Lower error here reflects station-specific persistence that covariate-only O/E models intentionally exclude." />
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
                    ["Additive Negative Binomial", chronological.additive_nb2],
                    ["Interaction Negative Binomial", chronological.interaction_nb2],
                    ["Interaction Poisson", chronological.interaction_poisson],
                  ] as const
                ).map(([name, spec]) => (
                  <tr key={name} className="hover:bg-slate-800/40">
                    <td className="py-2 pr-3 font-medium text-slate-100">{name}</td>
                    <td className="py-2 px-3 text-right text-slate-300">{spec.mae.toFixed(4)}</td>
                    <td className="py-2 px-3 text-right text-slate-300">{spec.rmse.toFixed(4)}</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-sky-400">
                      {spec.mean_poisson_deviance.toFixed(4)}
                    </td>
                    <td className="py-2 pl-3 text-right font-mono text-slate-400">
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

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="rounded border border-slate-800 bg-[#0F1624] p-5">
          <h2 className="text-sm font-semibold text-slate-100">
            {METRIC_INFO[selectedMetric].label} Comparison
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Lower is better. Interaction terms consistently improve fit across both evaluation
            regimes.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonChartData}
                margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="spec" tick={{ fontSize: 11, fill: "#CBD5E1" }} />
                <YAxis tick={{ fontSize: 11, fill: "#94A3B8" }} width={44} />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: number) => v.toFixed(4)}
                />
                <Legend wrapperStyle={{ fontSize: "12px", color: "#CBD5E1" }} />
                <Bar
                  dataKey="groupkfold"
                  name="5-Fold GroupKFold"
                  fill="#14B8A6"
                  radius={[2, 2, 0, 0]}
                />
                <Bar
                  dataKey="chronological"
                  name="Chronological Holdout"
                  fill="#38BDF8"
                  radius={[2, 2, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded border border-slate-800 bg-[#0F1624] p-5">
          <h2 className="text-sm font-semibold text-slate-100">
            Fold-by-Fold GroupKFold {METRIC_INFO[selectedMetric].short} (Folds 0–4)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Consistent performance across all five station-clustered folds.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={foldChartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="fold" tick={{ fontSize: 11, fill: "#CBD5E1" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#94A3B8" }}
                  width={44}
                  domain={["auto", "auto"]}
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: number) => v.toFixed(4)}
                />
                <Legend wrapperStyle={{ fontSize: "12px", color: "#CBD5E1" }} />
                <Line
                  type="monotone"
                  dataKey="additive_nb2"
                  name="Additive NB2"
                  stroke="#94A3B8"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="interaction_nb2"
                  name="Interaction NB2"
                  stroke="#14B8A6"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="interaction_poisson"
                  name="Interaction Poisson"
                  stroke="#38BDF8"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Why Negative Binomial? Overdispersion & Zero-Frequency Behaviour */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 rounded border border-slate-800 bg-[#0F1624] p-5 space-y-4">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-teal-400">
              DISTRIBUTIONAL DIAGNOSTICS
            </span>
            <h2 className="text-sm font-semibold text-slate-100 mt-0.5">
              Why Negative Binomial (NB2) Is Required
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              While Interaction Poisson achieves slightly lower point-error metrics, charging counts
              exhibit strong <span className="text-slate-200 font-medium">overdispersion</span> and{" "}
              <span className="text-slate-200 font-medium">excess zeros</span>.
            </p>
          </div>

          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-medium">
                <th className="py-2 pr-2">Diagnostic (Full Sample)</th>
                <th className="py-2 px-2 text-right">Poisson</th>
                <th className="py-2 pl-2 text-right">
                  NB2 (α = {diagnostics.alpha_full_sample.toFixed(3)})
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              <tr>
                <td className="py-2 pr-2 text-slate-300">Log-Likelihood</td>
                <td className="py-2 px-2 text-right text-slate-400">
                  {Math.round(diagnostics.poisson.loglik).toLocaleString()}
                </td>
                <td className="py-2 pl-2 text-right font-mono font-semibold text-teal-400">
                  {Math.round(diagnostics.nb2.loglik).toLocaleString()}
                </td>
              </tr>
              <tr>
                <td className="py-2 pr-2 text-slate-300">Pearson χ² / df (Ideal ≈ 1.0)</td>
                <td className="py-2 px-2 text-right text-amber-300">
                  {diagnostics.poisson.pearson_chi2_over_df.toFixed(3)}
                </td>
                <td className="py-2 pl-2 text-right font-mono font-semibold text-teal-400">
                  {diagnostics.nb2.pearson_chi2_over_df.toFixed(3)}
                </td>
              </tr>
              <tr>
                <td className="py-2 pr-2 text-slate-300">
                  Predicted Zero Share (Obs: {(diagnostics.observed_zero_share * 100).toFixed(2)}%)
                </td>
                <td className="py-2 px-2 text-right text-amber-300">
                  {(diagnostics.poisson.predicted_zero_share * 100).toFixed(2)}%
                </td>
                <td className="py-2 pl-2 text-right font-mono font-semibold text-teal-400">
                  {(diagnostics.nb2.predicted_zero_share * 100).toFixed(2)}%
                </td>
              </tr>
            </tbody>
          </table>

          <div className="rounded border border-slate-800 bg-[#0B101B] p-3 text-xs text-slate-400 space-y-1">
            <div>
              <span className="font-semibold text-slate-200">Exposure Offset Check: </span>
              Free γ = {exposure_offset_test.gamma.toFixed(4)} (95% CI{" "}
              {exposure_offset_test.ci95[0].toFixed(3)}–{exposure_offset_test.ci95[1].toFixed(3)}).
              Offset γ = 1 is retained because station O/E Spearman correlation is{" "}
              <span className="font-mono text-teal-400">
                {exposure_offset_test.station_oe_rank_correlation_spearman.toFixed(4)}
              </span>
              .
            </div>
          </div>
        </div>

        <div className="xl:col-span-7 rounded border border-slate-800 bg-[#0F1624] p-5">
          <h2 className="text-sm font-semibold text-slate-100">
            Out-of-Fold Calibration by Predicted Decile (Interaction NB2)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Mean observed vs. mean predicted count across 10 frequency-weighted deciles of μ
            (10,526,856 cells).
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={oof_summary.interaction_nb2.calibration_deciles}
                margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="decile"
                  tickFormatter={(d: number) => `D${d}`}
                  tick={{ fontSize: 11, fill: "#CBD5E1" }}
                />
                <YAxis tick={{ fontSize: 11, fill: "#94A3B8" }} width={40} />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v: number) => v.toFixed(4)}
                  labelFormatter={(d: number) => `Predicted Decile ${d}`}
                />
                <Legend wrapperStyle={{ fontSize: "12px", color: "#CBD5E1" }} />
                <Bar
                  dataKey="mean_observed"
                  name="Mean Observed"
                  fill="#14B8A6"
                  radius={[2, 2, 0, 0]}
                />
                <Bar
                  dataKey="mean_predicted"
                  name="Mean Predicted"
                  fill="#64748B"
                  radius={[2, 2, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full-Sample Coefficients Table */}
      <div className="rounded border border-slate-800 bg-[#0F1624] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Full-Sample Interaction NB2 Coefficients (68 Terms)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Cluster-robust standard errors and 5-fold parameter range from{" "}
              <span className="font-mono">azure_full_sample_coefficients.csv</span>.
            </p>
          </div>
          <input
            type="text"
            value={coefFilter}
            onChange={(e) => setCoefFilter(e.target.value)}
            placeholder="Filter terms (e.g. site_, hour_, july)"
            className="w-full sm:w-64 rounded border border-slate-700 bg-[#0B101B] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
          />
        </div>
        <div className="max-h-96 overflow-y-auto border border-slate-800 rounded">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#0B101B] border-b border-slate-800 text-slate-400 font-medium">
              <tr>
                <th className="py-2 px-3">Term</th>
                <th className="py-2 px-3 text-right">Coefficient</th>
                <th className="py-2 px-3 text-right">Cluster-Robust SE</th>
                <th className="py-2 px-3 text-right">5-Fold Min</th>
                <th className="py-2 px-3 text-right">5-Fold Max</th>
                <th className="py-2 px-3 text-right">5-Fold SD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 tabular-nums">
              {filteredCoefs.map((c) => (
                <tr key={c.term} className="hover:bg-slate-800/40">
                  <td className="py-1.5 px-3 font-mono text-slate-200">{c.term}</td>
                  <td className="py-1.5 px-3 text-right font-mono font-medium text-teal-400">
                    {c.coefficient.toFixed(4)}
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-300">
                    {c.se_cluster_robust.toFixed(4)}
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-400">
                    {c.fold_min.toFixed(4)}
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-400">
                    {c.fold_max.toFixed(4)}
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-500">
                    {c.fold_sd.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
