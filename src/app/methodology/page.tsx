import { AlertCircle, BookOpen, Cpu, Database, GitBranch, Scale, ShieldAlert } from "lucide-react";
import { SectionHeader } from "@/components/DataState";

export default function MethodologyPage() {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Methodology &amp; Technical Reference"
        subtitle="Data engineering, statistical specifications, validation design, and documented limitations of the Phase 3 pipeline."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Data Processing */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Database className="h-4 w-4 text-teal-700" />
            <h2>1. Data-Processing Methodology</h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            The analytical panel covers <span className="font-semibold text-slate-800">8,506</span> EV
            charging stations (all with <span className="font-mono">capacity_status = resolved</span>)
            across two historical months: <span className="font-semibold">January 2025</span> (31 days,
            including the Spring Festival indicator window{" "}
            <span className="font-mono">2025-01-28</span> to{" "}
            <span className="font-mono">2025-01-31</span>) and{" "}
            <span className="font-semibold">July 2025</span> (31 days).
          </p>
          <ul className="list-disc pl-5 text-xs leading-relaxed text-slate-600 space-y-1">
            <li>
              <span className="font-semibold text-slate-800">Target variable:</span>{" "}
              <span className="font-mono">recorded_transaction_rows</span> per station-day-hour cell
              (8,380,127 total observed transactions).
            </li>
            <li>
              <span className="font-semibold text-slate-800">Exposure offset:</span>{" "}
              <span className="font-mono">nominal_installed_connector_hours</span> (121,696,824 total
              connector-hours), assuming 24-hour nominal availability.
            </li>
            <li>
              <span className="font-semibold text-slate-800">Site categories:</span> 16 distinct
              facility types, with <span className="font-mono">其他</span> (Other, 2,557 stations)
              serving as the regression reference level.
            </li>
          </ul>
        </section>

        {/* 2. Frequency-Weighted Observations */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Cpu className="h-4 w-4 text-teal-700" />
            <h2>2. Frequency-Weighted Observations</h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            At station-day-hour resolution, the full dataset contains{" "}
            <span className="font-semibold text-slate-800">10,526,856</span> cells. Because many
            day-hour cells within the same station and month share identical covariate vectors and
            identical observed counts <span className="font-mono">y</span>, the pipeline collapses
            identical <span className="font-mono">(station_id, month, covariates, y)</span> rows and
            attaches an integer frequency weight <span className="font-mono">freq</span>.
          </p>
          <div className="rounded-md bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
            This lossless compression reduces the design matrix from{" "}
            <span className="font-mono font-semibold">10,526,856</span> original cells to{" "}
            <span className="font-mono font-semibold">1,790,610</span> weighted rows while
            preserving exact log-likelihoods, gradients, and out-of-fold evaluation totals.
          </div>
        </section>

        {/* 3. Statistical Model Specifications */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <BookOpen className="h-4 w-4 text-teal-700" />
            <h2>3. Statistical Model Specifications</h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            Three generalized linear count models with log link and fixed exposure offset{" "}
            <span className="font-mono">log(exposure)</span> (coefficient fixed at 1) are estimated:
          </p>
          <ul className="list-disc pl-5 text-xs leading-relaxed text-slate-600 space-y-1.5">
            <li>
              <span className="font-semibold text-slate-800">Additive NB2 (45 parameters):</span>{" "}
              Negative Binomial 2 with intercept, 23 hour indicators, <span className="font-mono">month_july</span>,{" "}
              <span className="font-mono">weekend</span>, <span className="font-mono">spring_festival</span>,
              15 site-category indicators, <span className="font-mono">dc_connector_share</span>,{" "}
              <span className="font-mono">log_power_per_connector</span>, and{" "}
              <span className="font-mono">log_grid_density</span>.
            </li>
            <li>
              <span className="font-semibold text-slate-800">Interaction NB2 (68 parameters):</span>{" "}
              Adds 23 <span className="font-mono">hour_h × month_july</span> interaction terms to
              capture seasonal shifts in diurnal charging curves. Selected for O/E benchmarking because
              NB2 accounts for overdispersion (α = 1.8669 full-sample) and matches the observed 78.30%
              zero share (77.34% predicted vs. 68.83% for Poisson).
            </li>
            <li>
              <span className="font-semibold text-slate-800">Interaction Poisson (68 parameters):</span>{" "}
              Same linear predictor without overdispersion parameter α.
            </li>
          </ul>
        </section>

        {/* 4. GroupKFold & Chronological Holdout */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <GitBranch className="h-4 w-4 text-teal-700" />
            <h2>4. GroupKFold &amp; 5. Chronological Holdout</h2>
          </div>
          <ul className="list-disc pl-5 text-xs leading-relaxed text-slate-600 space-y-2">
            <li>
              <span className="font-semibold text-slate-800">5-Fold GroupKFold:</span> Stations are
              partitioned into 5 disjoint folds (<span className="font-mono">n_splits = 5</span>,{" "}
              <span className="font-mono">fold_seed = 11</span>; ~1,701–1,702 test stations per fold).
              Grouping by <span className="font-mono">station_id</span> prevents data leakage across
              observations from the same station and ensures out-of-fold predictions reflect
              generalization to unseen stations. NB2 dispersion α is estimated strictly on training
              folds.
            </li>
            <li>
              <span className="font-semibold text-slate-800">Chronological Holdout:</span> Models are
              trained on January 2025 and evaluated on July 2025 across{" "}
              <span className="font-semibold">14,149</span> training-eligible station-months (
              <span className="font-mono">2,377,032</span> cells). A station-mean baseline is included
              to benchmark temporal persistence against covariate-only generalization.
            </li>
          </ul>
        </section>

        {/* 6. Station-Level O/E Analysis */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Scale className="h-4 w-4 text-teal-700" />
            <h2>6. Station-Level Observed-to-Expected (O/E) Analysis</h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            For each station, <span className="font-mono font-semibold">O/E = observed_rows / expected_rows</span>,
            summing out-of-fold Interaction NB2 expectations across all observed station-day-hour cells.
            Month-to-month stability is measured by{" "}
            <span className="font-mono">oe_month_instability = |ln(oe_jul / oe_jan)|</span>.
          </p>
          <p className="text-xs leading-relaxed text-slate-600">
            To avoid ranking low-volume noise, priority rankings (<span className="font-mono">priority_rank</span>{" "}
            1–6,124) are restricted to stations meeting both eligibility thresholds:{" "}
            <span className="font-mono">observed_rows &ge; 30</span> and{" "}
            <span className="font-mono">nominal_installed_connector_hours &ge; 3,000</span>. Uncertainty
            ranges are estimated via block bootstrap across block lengths of 1, 3, 7, and 14 days
            combined with parameter uncertainty.
          </p>
        </section>

        {/* 7. Model Limitations */}
        <section className="rounded-lg border border-amber-200 bg-amber-50/50 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
            <ShieldAlert className="h-4 w-4 text-amber-700" />
            <h2>7. Documented Model Limitations</h2>
          </div>
          <ul className="list-disc pl-5 text-xs leading-relaxed text-amber-950/90 space-y-1.5">
            <li>
              <span className="font-semibold">Actual availability is not observed:</span> Exposure uses
              nominal 24-hour installed connector-hours. A low O/E ratio may reflect true low demand,
              unrecorded hardware outages, site access restrictions, or data-reporting gaps.
            </li>
            <li>
              <span className="font-semibold">Within-station residual autocorrelation:</span> Pearson
              residuals exhibit strong temporal dependence (hourly lag-1 = 0.317, lag-24 = 0.383;
              station-day lag-1 = 0.769, lag-7 = 0.676). Consequently, independence-based likelihood
              ratio p-values are optimistic, and independence confidence intervals / &ldquo;excludes 1&rdquo;
              selection rules are explicitly withdrawn.
            </li>
            <li>
              <span className="font-semibold">Descriptive uncertainty indicators:</span> Block-7 and
              combined O/E bands are descriptive model-based indicators, not validated 95% confidence
              intervals.
            </li>
            <li>
              <span className="font-semibold">Historical two-month scope:</span> Results reflect
              January and July 2025 only and are not a real-time operational feed.
            </li>
          </ul>
        </section>
      </div>

      {/* Exposure Offset Sensitivity */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 flex items-start gap-3">
        <AlertCircle className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed text-slate-600">
          <span className="font-semibold text-slate-900">Exposure Offset Sensitivity Check: </span>
          Estimating a free exposure elasticity yielded{" "}
          <span className="font-mono">γ = 1.0761</span> (cluster-robust SE{" "}
          <span className="font-mono">0.0166</span>, 95% CI{" "}
          <span className="font-mono">1.0435–1.1087</span>). Although statistically distinguishable
          from 1, the station O/E ranking is near-invariant (Spearman{" "}
          <span className="font-mono font-semibold">0.9982</span>), so the fixed offset (γ = 1) is
          retained to preserve direct interpretability of O/E as a rate per nominal installed
          connector-hour.
        </div>
      </div>
    </div>
  );
}
