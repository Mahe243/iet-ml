export interface OverviewData {
  summary: {
    total_stations: number;
    eligible_stations: number;
    ineligible_stations: number;
    weighted_observations: number;
    original_cells: number;
    total_observed_rows: number;
    total_expected_rows: number;
    network_oe: number;
    total_connector_hours: number;
    total_connectors: number;
    total_piles: number;
    total_power_kw: number;
    model_specifications: number;
    cv_folds: number;
    fold_seed: number;
    coverage_months: string[];
    coverage_days: number;
    spring_festival_window: [string, string];
    thresholds: {
      min_observed_rows: number;
      min_connector_hours: number;
    };
    oe_percentiles_eligible: {
      p1: number;
      p5: number;
      p25: number;
      p50: number;
      p75: number;
      p95: number;
    };
  };
  daily_series: {
    date: string;
    month: string;
    active_stations: number;
    observed: number;
    expected: number;
    exposure: number;
    oe: number;
  }[];
  site_categories: {
    category: string;
    label_en: string;
    stations: number;
    eligible_stations: number;
    observed: number;
    expected: number;
    aggregate_oe: number;
    median_oe: number;
    connectors: number;
    power_kw: number;
  }[];
  oe_histogram: {
    bin: string;
    count: number;
  }[];
  hourly_profile: {
    hour: string;
    jan_relative_rate: number;
    jul_relative_rate: number;
  }[];
}

export interface StationRecord {
  id: string;
  cat: string;
  catEn: string;
  grid: string;
  conn: number;
  piles: number;
  kw: number;
  obs: number;
  exp: number;
  expo: number;
  days: number;
  oe: number;
  oeJan: number | null;
  oeJul: number | null;
  instab: number | null;
  lo7: number;
  hi7: number;
  loComb: number;
  hiComb: number;
  sdParam: number;
  sdBlock7: number;
  sdComb: number;
  elig: boolean;
  rank: number | null;
  cap: string;
}

export interface StationDayRecord {
  d: string;
  m: string;
  o: number;
  e: number;
  x: number;
}

export interface FoldMetricEntry {
  fold: number;
  test_stations: number;
  alpha_training_only: number | null;
  model: {
    mae: number;
    rmse: number;
    mean_poisson_deviance: number;
    cells: number;
    mean_nb2_loglik?: number;
  };
  pooled_baseline: {
    mae: number;
    rmse: number;
    mean_poisson_deviance: number;
    cells: number;
  };
}

export interface ModelSpecCV {
  alpha_by_fold: (number | null)[];
  mean_across_folds: {
    mae: number;
    rmse: number;
    mean_poisson_deviance: number;
  };
  baseline_mean_across_folds: {
    mae: number;
    rmse: number;
    mean_poisson_deviance: number;
  };
  per_fold: FoldMetricEntry[];
}

export interface ModelsData {
  groupkfold: {
    additive_nb2: ModelSpecCV;
    interaction_nb2: ModelSpecCV;
    interaction_poisson: ModelSpecCV;
  };
  chronological: {
    baseline_station_mean: {
      mae: number;
      rmse: number;
      mean_poisson_deviance: number;
      cells: number;
    };
    test_station_months: number;
    additive_nb2: {
      alpha_training_only: number;
      mae: number;
      rmse: number;
      mean_poisson_deviance: number;
      cells: number;
      mean_nb2_loglik: number;
    };
    interaction_nb2: {
      alpha_training_only: number;
      mae: number;
      rmse: number;
      mean_poisson_deviance: number;
      cells: number;
      mean_nb2_loglik: number;
    };
    interaction_poisson: {
      alpha_training_only: null;
      mae: number;
      rmse: number;
      mean_poisson_deviance: number;
      cells: number;
    };
  };
  diagnostics: {
    alpha_full_sample: number;
    n_rows_weighted: number;
    df_model: number;
    poisson: {
      loglik: number;
      pearson_chi2: number;
      pearson_chi2_over_df: number;
      predicted_zero_share: number;
    };
    nb2: {
      loglik: number;
      pearson_chi2: number;
      pearson_chi2_over_df: number;
      predicted_zero_share: number;
    };
    observed_zero_share: number;
    lr_test_boundary_aware: {
      statistic: number;
      null: string;
      p_value: number;
    };
    within_station_hourly_residual_autocorrelation: {
      lag1_hours: number;
      lag2_hours: number;
      lag7_hours: number;
      lag24_hours: number;
    };
  };
  station_day_autocorrelation: {
    resolution: string;
    alpha_fixed: number;
    cells: number;
    design_columns: number;
    pearson_residual_lags: {
      lag_days: number;
      pairs: number;
      autocorrelation: number;
    }[];
    interpretation: string;
  };
  exposure_offset_test: {
    gamma: number;
    se_cluster: number;
    ci95: [number, number];
    z_vs_gamma_equals_1: number;
    p_vs_gamma_equals_1: number;
    station_oe_rank_correlation_spearman: number;
    mean_abs_station_rank_shift: number;
    decision: string;
  };
  station_oe_summary: {
    specification: string;
    alpha_full_sample_refit: number;
    stations: number;
    eligible_stations: number;
    block_bootstrap_median_sd_log_oe_by_block_length: Record<string, number>;
    median_sd_log_expected_from_parameter_uncertainty: number;
    median_sd_log_combined_block7: number;
    uncertainty_label: string;
  };
  full_sample_coefficients: {
    term: string;
    coefficient: number;
    se_cluster_robust: number;
    fold_min: number;
    fold_max: number;
    fold_sd: number;
  }[];
  oof_summary: Record<
    "additive_nb2" | "interaction_nb2" | "interaction_poisson",
    {
      total_weighted_rows: number;
      total_original_cells: number;
      total_observed: number;
      total_predicted: number;
      by_month: {
        month: string;
        weighted_rows: number;
        original_cells: number;
        observed_total: number;
        predicted_total: number;
      }[];
      by_fold: {
        fold: number;
        weighted_rows: number;
        original_cells: number;
        observed_total: number;
        predicted_total: number;
      }[];
      calibration_deciles: {
        decile: number;
        mean_observed: number;
        mean_predicted: number;
        cells: number;
      }[];
    }
  >;
}

export interface ValidationData {
  overall_verdict: string;
  reference: string;
  azure_environment: Record<string, string>;
  reference_environment: Record<string, string>;
  runtime: {
    total_seconds: number;
    peak_memory_gb: number;
  };
  coefficients_by_fold: {
    specification: string;
    status: string;
    max_abs_diff: number;
    term: string;
  }[];
  nb2_dispersion: {
    specification: string;
    fold: number;
    azure: number;
    reference: number;
    abs_diff: number;
  }[];
  oof_predictions: {
    rows_compared: number;
    rows_unmatched: number;
    max_abs_diff: number;
    max_rel_diff: number;
    mean_abs_diff: number;
  };
  groupkfold_metrics: {
    specification: string;
    metric: string;
    azure: number;
    reference: number;
    rel_diff: number;
  }[];
  chronological_holdout: {
    station_months_scored: number;
    metrics: {
      specification: string;
      metric: string;
      azure: number;
      reference: number;
      rel_diff: number;
    }[];
  };
  station_oe_rankings: {
    stations_compared: number;
    spearman_correlation: number;
    mean_abs_rank_shift: number;
    max_abs_rank_shift: number;
    max_rel_oe_diff: number;
    observed_counts_identical: boolean;
  };
  summary_table: {
    quantity: string;
    max_difference: string;
    verdict: string;
    likely_cause: string;
  }[];
}
