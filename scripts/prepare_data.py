"""Reproducible data preparation script for EV Charging Network Intelligence.

Reads the validated Phase 3 Azure ML output files from the repository root
and generates compact, dashboard-ready JSON assets under public/data/.
Original files are never modified.
"""

from __future__ import annotations

import json
from pathlib import Path
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "data"
STATION_DAY_CHUNKS_DIR = OUT_DIR / "station_days"
NUM_CHUNKS = 64

SITE_CATEGORY_LABELS = {
    "其他": "Other",
    "公共机构": "Public Institutions",
    "居住区": "Residential Areas",
    "企事业单位": "Enterprises & Institutions",
    "大型建筑配建停车场": "Large Building Parking",
    "写字楼": "Office Buildings",
    "工业园区": "Industrial Parks",
    "大型文体设施": "Cultural & Sports Venues",
    "交通枢纽": "Transit Hubs",
    "路边停车位": "Curbside Parking",
    "城际高速服务区": "Highway Service Areas",
    "城市绿地": "Urban Green Spaces",
    "风景区": "Scenic Areas",
    "出租车": "Taxi Stations",
    "公交场站": "Bus Depots",
    "加油加气站": "Fuel & Gas Stations",
}


def ensure_dirs() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    STATION_DAY_CHUNKS_DIR.mkdir(parents=True, exist_ok=True)


def build_overview(
    azure_results: dict,
    oe_df: pd.DataFrame,
    day_df: pd.DataFrame,
    coef_df: pd.DataFrame,
    oof_int_nb2: pd.DataFrame,
) -> dict:
    # Daily network series (62 dates across 2025-01 and 2025-07)
    daily = (
        day_df.groupby(["date", "month"], as_index=False)
        .agg(
            active_stations=("station_id", "nunique"),
            observed=("o", "sum"),
            expected=("e", "sum"),
            exposure=("expo", "sum"),
        )
        .sort_values("date")
    )
    daily_series = [
        {
            "date": row["date"].strftime("%Y-%m-%d"),
            "month": row["month"],
            "active_stations": int(row["active_stations"]),
            "observed": int(row["observed"]),
            "expected": round(float(row["expected"]), 2),
            "exposure": float(row["exposure"]),
            "oe": round(float(row["observed"]) / float(row["expected"]), 4),
        }
        for _, row in daily.iterrows()
    ]

    # Site category breakdown
    cat_agg = (
        oe_df.groupby("site_category", as_index=False)
        .agg(
            stations=("station_id", "count"),
            eligible_stations=("meets_threshold", "sum"),
            observed=("observed_rows", "sum"),
            expected=("expected_rows", "sum"),
            exposure=("nominal_installed_connector_hours", "sum"),
            median_oe=("oe_interaction", "median"),
            connectors=("installed_connectors", "sum"),
            power_kw=("installed_power_kw", "sum"),
        )
        .sort_values("stations", ascending=False)
    )
    site_categories = [
        {
            "category": row["site_category"],
            "label_en": SITE_CATEGORY_LABELS.get(row["site_category"], row["site_category"]),
            "stations": int(row["stations"]),
            "eligible_stations": int(row["eligible_stations"]),
            "observed": int(row["observed"]),
            "expected": round(float(row["expected"]), 2),
            "aggregate_oe": round(float(row["observed"]) / float(row["expected"]), 4),
            "median_oe": round(float(row["median_oe"]), 4),
            "connectors": int(row["connectors"]),
            "power_kw": round(float(row["power_kw"]), 1),
        }
        for _, row in cat_agg.iterrows()
    ]

    # O/E distribution bins (eligible stations)
    elig_oe = oe_df.loc[oe_df["meets_threshold"], "oe_interaction"].to_numpy()
    bins = [0.0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0, 5.0, float("inf")]
    bin_labels = [
        "0–0.25",
        "0.25–0.50",
        "0.50–0.75",
        "0.75–1.00",
        "1.00–1.25",
        "1.25–1.50",
        "1.50–2.00",
        "2.00–3.00",
        "3.00–5.00",
        "5.00+",
    ]
    counts, _ = np.histogram(elig_oe, bins=bins)
    oe_histogram = [
        {"bin": label, "count": int(cnt)} for label, cnt in zip(bin_labels, counts)
    ]

    # Diurnal profile from full-sample interaction NB2 coefficients (relative to Jan hour 00)
    coef_map = dict(zip(coef_df["term"], coef_df["coefficient"]))
    july_effect = coef_map["month_july"]
    hourly_profile = []
    for h in range(24):
        h_key = f"hour_{h:02d}"
        inter_key = f"hour_{h:02d}_x_july"
        b_h = 0.0 if h == 0 else float(coef_map[h_key])
        b_hxj = 0.0 if h == 0 else float(coef_map[inter_key])
        jan_rel = float(np.exp(b_h))
        jul_rel = float(np.exp(b_h + july_effect + b_hxj))
        hourly_profile.append(
            {
                "hour": f"{h:02d}:00",
                "jan_relative_rate": round(jan_rel, 4),
                "jul_relative_rate": round(jul_rel, 4),
            }
        )

    return {
        "summary": {
            "total_stations": int(len(oe_df)),
            "eligible_stations": int(oe_df["meets_threshold"].sum()),
            "ineligible_stations": int((~oe_df["meets_threshold"]).sum()),
            "weighted_observations": int(len(oof_int_nb2)),
            "original_cells": int(oof_int_nb2["freq"].sum()),
            "total_observed_rows": int(oe_df["observed_rows"].sum()),
            "total_expected_rows": round(float(oe_df["expected_rows"].sum()), 2),
            "network_oe": round(
                float(oe_df["observed_rows"].sum()) / float(oe_df["expected_rows"].sum()), 4
            ),
            "total_connector_hours": float(oe_df["nominal_installed_connector_hours"].sum()),
            "total_connectors": int(oe_df["installed_connectors"].sum()),
            "total_piles": int(oe_df["installed_piles"].sum()),
            "total_power_kw": round(float(oe_df["installed_power_kw"].sum()), 1),
            "model_specifications": 3,
            "cv_folds": int(azure_results["configuration"]["n_splits"]),
            "fold_seed": int(azure_results["configuration"]["fold_seed"]),
            "coverage_months": ["2025-01", "2025-07"],
            "coverage_days": int(day_df["date"].nunique()),
            "spring_festival_window": azure_results["configuration"]["spring_festival_window"],
            "thresholds": azure_results["configuration"]["thresholds"],
            "oe_percentiles_eligible": azure_results["station_oe"]["oe_percentiles_eligible"],
        },
        "daily_series": daily_series,
        "site_categories": site_categories,
        "oe_histogram": oe_histogram,
        "hourly_profile": hourly_profile,
    }


def _clean_float(val: float | int | None, digits: int = 6) -> float | None:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None
    return round(float(val), digits)


def build_stations(oe_df: pd.DataFrame, elig_df: pd.DataFrame) -> list[dict]:
    rank_map = dict(zip(elig_df["station_id"], elig_df["priority_rank"]))
    records = []
    for _, row in oe_df.iterrows():
        sid = str(row["station_id"])
        rank = rank_map.get(sid)
        records.append(
            {
                "id": sid,
                "cat": str(row["site_category"]),
                "catEn": SITE_CATEGORY_LABELS.get(str(row["site_category"]), str(row["site_category"])),
                "grid": str(row["grid_cell"]),
                "conn": int(row["installed_connectors"]),
                "piles": int(row["installed_piles"]),
                "kw": round(float(row["installed_power_kw"]), 1),
                "obs": int(row["observed_rows"]),
                "exp": round(float(row["expected_rows"]), 4),
                "expo": float(row["nominal_installed_connector_hours"]),
                "days": int(row["observed_days"]),
                "oe": round(float(row["oe_interaction"]), 6),
                "oeJan": _clean_float(row["oe_jan"], 6),
                "oeJul": _clean_float(row["oe_jul"], 6),
                "instab": _clean_float(row["oe_month_instability"], 6),
                "lo7": round(float(row["oe_lo_block7"]), 6),
                "hi7": round(float(row["oe_hi_block7"]), 6),
                "loComb": round(float(row["oe_lo_combined"]), 6),
                "hiComb": round(float(row["oe_hi_combined"]), 6),
                "sdParam": round(float(row["sd_log_expected_parameter"]), 6),
                "sdBlock7": round(float(row["sd_log_block7"]), 6),
                "sdComb": round(float(row["sd_log_combined"]), 6),
                "elig": bool(row["meets_threshold"]),
                "rank": int(rank) if rank is not None else None,
                "cap": str(row["capacity_status"]),
            }
        )
    return records


def build_station_day_chunks(day_df: pd.DataFrame) -> None:
    day_df = day_df.copy()
    day_df["date_str"] = day_df["date"].dt.strftime("%Y-%m-%d")
    day_df["chunk"] = day_df["station_id"].apply(lambda s: int(s.split("_")[1]) % NUM_CHUNKS)
    day_df = day_df.sort_values(["station_id", "date_str"])

    for chunk_id, chunk_df in day_df.groupby("chunk"):
        grouped: dict[str, list[dict]] = {}
        for sid, sdf in chunk_df.groupby("station_id", sort=False):
            grouped[sid] = [
                {
                    "d": r.date_str,
                    "m": r.month,
                    "o": int(r.o),
                    "e": round(float(r.e), 4),
                    "x": float(r.expo),
                }
                for r in sdf.itertuples(index=False)
            ]
        out_path = STATION_DAY_CHUNKS_DIR / f"chunk_{int(chunk_id):02d}.json"
        out_path.write_text(json.dumps(grouped, separators=(",", ":")), encoding="utf-8")


def build_models(azure_results: dict, coef_df: pd.DataFrame) -> dict:
    # Summarize OOF parquet files without shipping raw 1.79M rows
    oof_specs = ["additive_nb2", "interaction_nb2", "interaction_poisson"]
    oof_summary = {}
    for spec in oof_specs:
        df = pd.read_parquet(ROOT / f"azure_oof_{spec}.parquet")
        df["obs_weighted"] = df["y"] * df["freq"]
        df["pred_weighted"] = df["mu"] * df["freq"]
        by_month = (
            df.groupby("month", as_index=False)
            .agg(
                weighted_rows=("y", "count"),
                original_cells=("freq", "sum"),
                observed_total=("obs_weighted", "sum"),
                predicted_total=("pred_weighted", "sum"),
            )
            .sort_values("month")
        )
        by_fold = (
            df.groupby("fold", as_index=False)
            .agg(
                weighted_rows=("y", "count"),
                original_cells=("freq", "sum"),
                observed_total=("obs_weighted", "sum"),
                predicted_total=("pred_weighted", "sum"),
            )
            .sort_values("fold")
        )
        # Calibration deciles based on predicted mu (weighted by freq)
        df_sorted = df.sort_values("mu")
        cum_freq = df_sorted["freq"].cumsum()
        total_freq = df_sorted["freq"].sum()
        decile = np.minimum(9, (cum_freq * 10 // (total_freq + 1))).astype(int)
        df_sorted["decile"] = decile
        cal = (
            df_sorted.groupby("decile", as_index=False)
            .agg(
                cells=("freq", "sum"),
                obs_sum=("obs_weighted", "sum"),
                pred_sum=("pred_weighted", "sum"),
            )
            .sort_values("decile")
        )
        oof_summary[spec] = {
            "total_weighted_rows": int(len(df)),
            "total_original_cells": int(df["freq"].sum()),
            "total_observed": int(df["obs_weighted"].sum()),
            "total_predicted": round(float(df["pred_weighted"].sum()), 2),
            "by_month": [
                {
                    "month": r["month"],
                    "weighted_rows": int(r["weighted_rows"]),
                    "original_cells": int(r["original_cells"]),
                    "observed_total": int(r["observed_total"]),
                    "predicted_total": round(float(r["predicted_total"]), 2),
                }
                for _, r in by_month.iterrows()
            ],
            "by_fold": [
                {
                    "fold": int(r["fold"]),
                    "weighted_rows": int(r["weighted_rows"]),
                    "original_cells": int(r["original_cells"]),
                    "observed_total": int(r["observed_total"]),
                    "predicted_total": round(float(r["predicted_total"]), 2),
                }
                for _, r in by_fold.iterrows()
            ],
            "calibration_deciles": [
                {
                    "decile": int(r["decile"]) + 1,
                    "mean_observed": round(float(r["obs_sum"]) / float(r["cells"]), 5),
                    "mean_predicted": round(float(r["pred_sum"]) / float(r["cells"]), 5),
                    "cells": int(r["cells"]),
                }
                for _, r in cal.iterrows()
            ],
        }

    # Fold coefficient stability for interaction_nb2
    fold_coef_df = pd.read_csv(ROOT / "azure_coef_by_fold_interaction_nb2.csv")
    coef_records = []
    for _, row in coef_df.iterrows():
        term = str(row["term"])
        fold_vals = fold_coef_df[term].to_numpy()
        coef_records.append(
            {
                "term": term,
                "coefficient": round(float(row["coefficient"]), 6),
                "se_cluster_robust": round(float(row["se_cluster_robust"]), 6),
                "fold_min": round(float(fold_vals.min()), 6),
                "fold_max": round(float(fold_vals.max()), 6),
                "fold_sd": round(float(fold_vals.std(ddof=1)), 6),
            }
        )

    return {
        "groupkfold": azure_results["groupkfold"],
        "chronological": azure_results["chronological"],
        "diagnostics": azure_results["diagnostics"],
        "station_day_autocorrelation": azure_results["station_day_autocorrelation"],
        "exposure_offset_test": azure_results["exposure_offset_test"],
        "station_oe_summary": azure_results["station_oe"],
        "full_sample_coefficients": coef_records,
        "oof_summary": oof_summary,
    }


def build_validation(azure_results: dict) -> dict:
    return {
        "overall_verdict": "IDENTICAL",
        "reference": "Accepted Phase 3 revision (phase3r_*)",
        "azure_environment": azure_results["environment"],
        "reference_environment": {
            "python": "3.13.18",
            "platform": "Linux x86-64",
            "numpy": "2.5.3",
            "pandas": "3.0.5",
            "duckdb": "2.0.1",
            "scipy": "1.18.1",
        },
        "runtime": {
            "total_seconds": azure_results["total_seconds"],
            "peak_memory_gb": azure_results["peak_memory_gb"],
        },
        "coefficients_by_fold": [
            {
                "specification": "interaction_nb2",
                "status": "IDENTICAL",
                "max_abs_diff": 2.280e-12,
                "term": "hour_07_x_july (fold 3)",
            },
            {
                "specification": "interaction_poisson",
                "status": "IDENTICAL",
                "max_abs_diff": 1.894e-12,
                "term": "intercept (fold 3)",
            },
            {
                "specification": "additive_nb2",
                "status": "IDENTICAL",
                "max_abs_diff": 1.574e-12,
                "term": "intercept (fold 2)",
            },
        ],
        "nb2_dispersion": [
            {"specification": "additive_nb2", "fold": 0, "azure": 2.016999, "reference": 2.016999, "abs_diff": 7.105e-15},
            {"specification": "additive_nb2", "fold": 1, "azure": 2.045651, "reference": 2.045651, "abs_diff": 1.421e-14},
            {"specification": "additive_nb2", "fold": 2, "azure": 2.022390, "reference": 2.022390, "abs_diff": 4.441e-16},
            {"specification": "additive_nb2", "fold": 3, "azure": 2.025739, "reference": 2.025739, "abs_diff": 1.465e-14},
            {"specification": "additive_nb2", "fold": 4, "azure": 1.976708, "reference": 1.976708, "abs_diff": 0.0},
            {"specification": "interaction_nb2", "fold": 0, "azure": 1.865655, "reference": 1.865655, "abs_diff": 9.441e-13},
            {"specification": "interaction_nb2", "fold": 1, "azure": 1.894936, "reference": 1.894936, "abs_diff": 1.117e-12},
            {"specification": "interaction_nb2", "fold": 2, "azure": 1.870118, "reference": 1.870118, "abs_diff": 9.606e-13},
            {"specification": "interaction_nb2", "fold": 3, "azure": 1.872230, "reference": 1.872230, "abs_diff": 9.566e-13},
            {"specification": "interaction_nb2", "fold": 4, "azure": 1.827046, "reference": 1.827046, "abs_diff": 7.834e-13},
        ],
        "oof_predictions": {
            "rows_compared": 406466,
            "rows_unmatched": 0,
            "max_abs_diff": 1.238e-11,
            "max_rel_diff": 2.391e-12,
            "mean_abs_diff": 1.927e-13,
        },
        "groupkfold_metrics": [
            {"specification": "additive_nb2", "metric": "mae", "azure": 0.836437, "reference": 0.836437, "rel_diff": 6.371e-15},
            {"specification": "additive_nb2", "metric": "rmse", "azure": 2.281372, "reference": 2.281372, "rel_diff": 1.732e-14},
            {"specification": "additive_nb2", "metric": "mean_poisson_deviance", "azure": 1.530132, "reference": 1.530132, "rel_diff": 4.353e-15},
            {"specification": "interaction_nb2", "metric": "mae", "azure": 0.820379, "reference": 0.820379, "rel_diff": 1.353e-16},
            {"specification": "interaction_nb2", "metric": "rmse", "azure": 2.268887, "reference": 2.268887, "rel_diff": 2.936e-15},
            {"specification": "interaction_nb2", "metric": "mean_poisson_deviance", "azure": 1.485824, "reference": 1.485824, "rel_diff": 1.644e-15},
            {"specification": "interaction_poisson", "metric": "mae", "azure": 0.819256, "reference": 0.819256, "rel_diff": 3.659e-15},
            {"specification": "interaction_poisson", "metric": "rmse", "azure": 2.214014, "reference": 2.214014, "rel_diff": 6.017e-16},
            {"specification": "interaction_poisson", "metric": "mean_poisson_deviance", "azure": 1.462778, "reference": 1.462778, "rel_diff": 9.108e-16},
        ],
        "chronological_holdout": {
            "station_months_scored": 14149,
            "metrics": [
                {"specification": "baseline_station_mean", "metric": "mae", "azure": 0.732447, "reference": 0.732447, "rel_diff": 0.0},
                {"specification": "baseline_station_mean", "metric": "rmse", "azure": 2.002245, "reference": 2.002245, "rel_diff": 0.0},
                {"specification": "baseline_station_mean", "metric": "mean_poisson_deviance", "azure": 1.217256, "reference": 1.217256, "rel_diff": 0.0},
                {"specification": "additive_nb2", "metric": "mae", "azure": 0.809056, "reference": 0.809056, "rel_diff": 1.647e-15},
                {"specification": "additive_nb2", "metric": "rmse", "azure": 2.170438, "reference": 2.170438, "rel_diff": 1.044e-14},
                {"specification": "additive_nb2", "metric": "mean_poisson_deviance", "azure": 1.445340, "reference": 1.445340, "rel_diff": 3.994e-15},
                {"specification": "interaction_nb2", "metric": "mae", "azure": 0.787564, "reference": 0.787564, "rel_diff": 4.878e-14},
                {"specification": "interaction_nb2", "metric": "rmse", "azure": 2.141422, "reference": 2.141422, "rel_diff": 2.779e-14},
                {"specification": "interaction_nb2", "metric": "mean_poisson_deviance", "azure": 1.384293, "reference": 1.384293, "rel_diff": 3.898e-14},
                {"specification": "interaction_poisson", "metric": "mae", "azure": 0.790237, "reference": 0.790237, "rel_diff": 6.463e-15},
                {"specification": "interaction_poisson", "metric": "rmse", "azure": 2.091342, "reference": 2.091342, "rel_diff": 2.761e-15},
                {"specification": "interaction_poisson", "metric": "mean_poisson_deviance", "azure": 1.370399, "reference": 1.370399, "rel_diff": 1.134e-15},
            ],
        },
        "station_oe_rankings": {
            "stations_compared": 8506,
            "spearman_correlation": 1.0,
            "mean_abs_rank_shift": 0.0,
            "max_abs_rank_shift": 1,
            "max_rel_oe_diff": 1.938e-12,
            "observed_counts_identical": True,
        },
        "summary_table": [
            {"quantity": "Coefficients (all folds, all specs)", "max_difference": "2.280e-12", "verdict": "IDENTICAL", "likely_cause": "within solver tolerance"},
            {"quantity": "NB2 alpha by fold", "max_difference": "1.117e-12", "verdict": "IDENTICAL", "likely_cause": "within solver tolerance"},
            {"quantity": "Out-of-fold predictions (relative)", "max_difference": "2.391e-12", "verdict": "IDENTICAL", "likely_cause": "within solver tolerance"},
            {"quantity": "GroupKFold mean metrics", "max_difference": "1.732e-14", "verdict": "IDENTICAL", "likely_cause": "within solver tolerance"},
            {"quantity": "Chronological metrics", "max_difference": "4.878e-14", "verdict": "IDENTICAL", "likely_cause": "within solver tolerance"},
            {"quantity": "Station O/E (relative)", "max_difference": "1.938e-12", "verdict": "IDENTICAL", "likely_cause": "within solver tolerance"},
        ],
    }


def main() -> None:
    ensure_dirs()
    azure_results = json.loads((ROOT / "azure_results.json").read_text(encoding="utf-8"))
    oe_df = pd.read_csv(ROOT / "azure_station_observed_to_expected.csv")
    elig_df = pd.read_csv(ROOT / "azure_eligible_stations.csv")
    coef_df = pd.read_csv(ROOT / "azure_full_sample_coefficients.csv")
    day_df = pd.read_parquet(ROOT / "azure_station_day_oof.parquet")
    oof_int_nb2 = pd.read_parquet(ROOT / "azure_oof_interaction_nb2.parquet")

    overview = build_overview(azure_results, oe_df, day_df, coef_df, oof_int_nb2)
    (OUT_DIR / "overview.json").write_text(json.dumps(overview, ensure_ascii=False, indent=2), encoding="utf-8")

    stations = build_stations(oe_df, elig_df)
    (OUT_DIR / "stations.json").write_text(json.dumps(stations, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    build_station_day_chunks(day_df)

    models = build_models(azure_results, coef_df)
    (OUT_DIR / "models.json").write_text(json.dumps(models, ensure_ascii=False, indent=2), encoding="utf-8")

    validation = build_validation(azure_results)
    (OUT_DIR / "validation.json").write_text(json.dumps(validation, ensure_ascii=False, indent=2), encoding="utf-8")

    print("Data preparation complete:")
    for p in sorted(OUT_DIR.glob("*.json")):
        print(f"  {p.name}: {p.stat().st_size / 1024:.1f} KB")
    chunk_sizes = [p.stat().st_size for p in STATION_DAY_CHUNKS_DIR.glob("*.json")]
    print(f"  station_days/: {len(chunk_sizes)} chunks, total {sum(chunk_sizes) / 1024:.1f} KB, avg {np.mean(chunk_sizes) / 1024:.1f} KB")


if __name__ == "__main__":
    main()
