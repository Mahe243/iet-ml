"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, ShieldAlert } from "lucide-react";
import { SectionHeader } from "@/components/DataState";

interface SectionItem {
  id: string;
  number: string;
  title: string;
  summary: string;
  warning?: boolean;
  content: React.ReactNode;
}

const SECTIONS: SectionItem[] = [
  {
    id: "dataset",
    number: "01",
    title: "Dataset and Coverage",
    summary: "8,506 stations across January & July 2025 (62 days, 10,526,856 station-day-hour cells).",
    content: (
      <div className="space-y-2 text-xs leading-relaxed text-slate-300">
        <p>
          The analytical panel covers <span className="font-mono text-slate-100">8,506</span> EV
          charging stations across two historical months:{" "}
          <span className="font-semibold text-slate-100">January 2025</span> (31 days,{" "}
          <span className="font-mono">2025-01-01</span> to{" "}
          <span className="font-mono">2025-01-31</span>) and{" "}
          <span className="font-semibold text-slate-100">July 2025</span> (31 days,{" "}
          <span className="font-mono">2025-07-01</span> to{" "}
          <span className="font-mono">2025-07-31</span>). This is strictly a historical dataset,
          not a real-time monitoring system.
        </p>
        <p>
          The target variable is <span className="font-mono text-teal-400">recorded_transaction_rows</span>{" "}
          (8,380,127 total transactions) at station-day-hour resolution, paired with{" "}
          <span className="font-mono text-teal-400">nominal_installed_connector_hours</span>{" "}
          (121,696,824 total connector-hours).
        </p>
      </div>
    ),
  },
  {
    id: "cleaning",
    number: "02",
    title: "Data Cleaning and Preprocessing",
    summary: "Resolved capacity metadata, 16 site categories, and Spring Festival indicator.",
    content: (
      <div className="space-y-2 text-xs leading-relaxed text-slate-300">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            All 8,506 stations have <span className="font-mono text-slate-100">capacity_status = resolved</span>{" "}
            with verified installed connectors, charging piles, and installed kW.
          </li>
          <li>
            Facility types are mapped to 16 site categories, with{" "}
            <span className="font-mono text-slate-100">其他</span> (Other, 2,557 stations) set as
            the regression reference level.
          </li>
          <li>
            Temporal covariates encode 24 hour-of-day indicators, a July indicator (
            <span className="font-mono">month_july</span>), a weekend indicator, and the Spring
            Festival window (<span className="font-mono">2025-01-28</span> to{" "}
            <span className="font-mono">2025-01-31</span>).
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: "compression",
    number: "03",
    title: "Frequency-Weighted Compression",
    summary: "Lossless reduction from 10,526,856 original cells to 1,790,610 weighted rows.",
    content: (
      <div className="space-y-3 text-xs leading-relaxed text-slate-300">
        <p>
          Within a station and month, many day-hour cells share identical covariate vectors and
          identical observed transaction counts <span className="font-mono">y</span>. Collapsing
          identical <span className="font-mono">(station_id, month, covariates, y)</span> rows and
          attaching an integer frequency weight <span className="font-mono">freq</span> preserves
          exact log-likelihoods, gradients, and out-of-fold evaluation sums.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center font-mono">
          <div className="rounded border border-slate-800 bg-[#0B101B] p-2.5">
            <div className="text-[10px] text-slate-500">ORIGINAL CELLS</div>
            <div className="text-sm font-semibold text-slate-100 mt-0.5">10,526,856</div>
          </div>
          <div className="rounded border border-slate-800 bg-[#0B101B] p-2.5 flex items-center justify-center text-teal-400">
            → Group by (station, month, X, y) →
          </div>
          <div className="rounded border border-teal-500/30 bg-teal-500/10 p-2.5">
            <div className="text-[10px] text-teal-300">WEIGHTED ROWS</div>
            <div className="text-sm font-semibold text-teal-300 mt-0.5">1,790,610 (5.88×)</div>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "specifications",
    number: "04",
    title: "Statistical Model Specifications",
    summary: "Additive NB2 (45 terms), Interaction NB2 (68 terms), and Interaction Poisson (68 terms).",
    content: (
      <div className="space-y-2 text-xs leading-relaxed text-slate-300">
        <p>
          All three specifications use a log link with exposure offset{" "}
          <span className="font-mono text-teal-400">log(nominal_installed_connector_hours)</span>{" "}
          fixed at coefficient 1:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <span className="font-semibold text-slate-100">Additive Negative Binomial (45 params):</span>{" "}
            Intercept, 23 hour indicators, <span className="font-mono">month_july</span>,{" "}
            <span className="font-mono">weekend</span>, <span className="font-mono">spring_festival</span>,
            15 site-category indicators, <span className="font-mono">dc_connector_share</span>,{" "}
            <span className="font-mono">log_power_per_connector</span>, and{" "}
            <span className="font-mono">log_grid_density</span>.
          </li>
          <li>
            <span className="font-semibold text-slate-100">Interaction Negative Binomial (68 params):</span>{" "}
            Adds 23 <span className="font-mono">hour_h × month_july</span> interactions. Selected
            for O/E benchmarking because NB2 handles overdispersion (α = 1.8669 full-sample) and
            matches the observed 78.30% zero share (77.34% predicted vs. 68.83% for Poisson).
          </li>
          <li>
            <span className="font-semibold text-slate-100">Interaction Poisson (68 params):</span>{" "}
            Identical linear predictor without dispersion parameter α.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: "cv",
    number: "05",
    title: "Cross-Validation (5-Fold GroupKFold)",
    summary: "Station-level partitioning (fold_seed = 11) prevents same-station leakage.",
    content: (
      <div className="space-y-2 text-xs leading-relaxed text-slate-300">
        <p>
          Stations are partitioned into 5 disjoint folds (<span className="font-mono">n_splits = 5</span>,{" "}
          <span className="font-mono">fold_seed = 11</span>; 1,701–1,702 test stations per fold).
          Grouping by <span className="font-mono">station_id</span> guarantees that all observations
          for a given station reside in either train or test, never both. NB2 dispersion α is
          estimated strictly on training folds.
        </p>
      </div>
    ),
  },
  {
    id: "holdout",
    number: "06",
    title: "Chronological Holdout",
    summary: "January 2025 training evaluated on July 2025 (14,149 station-months).",
    content: (
      <div className="space-y-2 text-xs leading-relaxed text-slate-300">
        <p>
          To evaluate temporal transferability, models are fit on January 2025 and scored on July
          2025 across <span className="font-mono text-slate-100">14,149</span> training-eligible
          station-months (<span className="font-mono">2,377,032</span> cells), benchmarked against
          each station&apos;s own January mean baseline.
        </p>
      </div>
    ),
  },
  {
    id: "oe",
    number: "07",
    title: "Station O/E Calculations & Eligibility",
    summary: "O/E = observed_rows / expected_rows; 6,124 stations ranked by priority.",
    content: (
      <div className="space-y-2 text-xs leading-relaxed text-slate-300">
        <p>
          For each station, <span className="font-mono text-teal-400">O/E = observed_rows / expected_rows</span>,
          where <span className="font-mono">expected_rows</span> sums out-of-fold Interaction NB2
          predictions. Month-to-month instability is measured as{" "}
          <span className="font-mono">|ln(oe_jul / oe_jan)|</span>.
        </p>
        <p>
          Priority rankings (<span className="font-mono">1–6,124</span>) are restricted to stations
          meeting both eligibility thresholds: <span className="font-mono">observed_rows &ge; 30</span>{" "}
          and <span className="font-mono">nominal_installed_connector_hours &ge; 3,000</span>.
        </p>
      </div>
    ),
  },
  {
    id: "uncertainty",
    number: "08",
    title: "Uncertainty Estimation",
    summary: "Block bootstrap (1, 3, 7, 14 days) combined with parameter uncertainty.",
    content: (
      <div className="space-y-2 text-xs leading-relaxed text-slate-300">
        <p>
          Because cells within a station are serially correlated, standard independence intervals are
          invalid. Station-level variability is quantified via block bootstrap across block lengths
          1, 3, 7, and 14 days (median log-O/E SD for block-7 = <span className="font-mono">0.1064</span>)
          combined with parameter uncertainty (median log-expected SD ={" "}
          <span className="font-mono">0.0359</span>; combined block-7 SD ={" "}
          <span className="font-mono">0.1185</span>).
        </p>
        <p className="text-amber-300">
          These ranges are descriptive model-based indicators, NOT validated 95% confidence
          intervals.
        </p>
      </div>
    ),
  },
  {
    id: "sensitivity",
    number: "09",
    title: "Sensitivity Analysis (Exposure Offset)",
    summary: "Free exposure elasticity γ = 1.0761 preserves station O/E ranking (Spearman 0.9982).",
    content: (
      <div className="space-y-2 text-xs leading-relaxed text-slate-300">
        <p>
          Estimating a free exposure elasticity yielded{" "}
          <span className="font-mono text-slate-100">γ = 1.0761</span> (cluster-robust SE{" "}
          <span className="font-mono">0.0166</span>, 95% CI{" "}
          <span className="font-mono">1.0435–1.1087</span>). Although statistically distinguishable
          from 1, station O/E rankings remain virtually invariant (Spearman{" "}
          <span className="font-mono text-teal-400">0.9982</span>), so the fixed offset (γ = 1) is
          retained to keep O/E directly interpretable per nominal connector-hour.
        </p>
      </div>
    ),
  },
  {
    id: "limitations",
    number: "10",
    title: "Documented Limitations",
    summary: "Unobserved actual uptime, strong residual autocorrelation, and two-month historical window.",
    warning: true,
    content: (
      <ul className="list-disc pl-5 text-xs leading-relaxed text-amber-200/90 space-y-1.5">
        <li>
          <span className="font-semibold text-amber-100">Actual availability is not observed:</span>{" "}
          Exposure represents nominal 24-hour installed connector-hours, not confirmed hardware
          uptime. Low O/E may reflect low demand, unrecorded outages, access limits, or reporting
          gaps.
        </li>
        <li>
          <span className="font-semibold text-amber-100">Within-station autocorrelation:</span>{" "}
          Pearson residuals show strong serial dependence (hourly lag-1 = 0.317, lag-24 = 0.383;
          station-day lag-1 = 0.769, lag-7 = 0.676). Independence-based confidence intervals and
          &ldquo;excludes 1&rdquo; selection rules are withdrawn.
        </li>
        <li>
          <span className="font-semibold text-amber-100">Descriptive indicators only:</span>{" "}
          Uncertainty bands must not be interpreted as validated 95% confidence intervals.
        </li>
        <li>
          <span className="font-semibold text-amber-100">Historical scope:</span> Covers January
          and July 2025 only; not a real-time operational monitoring feed.
        </li>
      </ul>
    ),
  },
];

export default function MethodologyPage() {
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set(["dataset", "specifications", "oe", "limitations"])
  );

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => setOpenIds(new Set(SECTIONS.map((s) => s.id)));
  const collapseAll = () => setOpenIds(new Set());

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Methodology &amp; Technical Reference"
        subtitle="Collapsible technical documentation of the Phase 3 data pipeline, model specifications, and documented limitations."
        right={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={expandAll}
              className="rounded border border-slate-700 bg-[#0F1624] px-3 py-1.5 text-xs text-slate-200 hover:border-teal-500/40"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="rounded border border-slate-700 bg-[#0F1624] px-3 py-1.5 text-xs text-slate-200 hover:border-teal-500/40"
            >
              Collapse All
            </button>
          </div>
        }
      />

      <div className="space-y-2.5">
        {SECTIONS.map((sec) => {
          const isOpen = openIds.has(sec.id);
          return (
            <div
              key={sec.id}
              className={`rounded border transition-colors ${
                sec.warning
                  ? "border-amber-500/40 bg-amber-950/15"
                  : "border-slate-800 bg-[#0F1624]"
              }`}
            >
              <button
                type="button"
                onClick={() => toggle(sec.id)}
                className="w-full flex items-center justify-between gap-4 px-4 py-3.5 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-mono text-xs font-semibold shrink-0 ${
                      sec.warning ? "text-amber-400" : "text-teal-400"
                    }`}
                  >
                    {sec.number}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {sec.warning && <ShieldAlert className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                      <span className="text-sm font-semibold text-slate-100">{sec.title}</span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">{sec.summary}</p>
                  </div>
                </div>
                {isOpen ? (
                  <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
                )}
              </button>
              {isOpen && (
                <div className="border-t border-slate-800/80 px-4 py-4">{sec.content}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
