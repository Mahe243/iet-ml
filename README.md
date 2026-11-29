# EV Charging Network Intelligence

Historical EV charging network analytics, station-level Observed-to-Expected (O/E) diagnostics, and predictive model evaluation built directly from validated Phase 3 Azure ML outputs.

## Pages & Capabilities

- **Network Overview (`/`)**: High-level network scale (8,506 stations, 6,124 eligible, 1,790,610 frequency-weighted observations, 10,526,856 original cells), daily observed vs. expected trajectories (Jan & Jul 2025), fitted diurnal rate multipliers, site-category breakdown, and O/E percentile distribution.
- **Station Intelligence (`/stations`)**: Searchable, sortable, filterable table of all 8,506 stations with priority rankings (`1–6,124`), O/E ratios, seasonal instability, slide-over station detail drawer with on-demand daily Observed vs. Expected charts, and filtered CSV export.
- **Model Performance (`/models`)**: Comparative evaluation of **Additive NB2**, **Interaction NB2**, and **Interaction Poisson** across 5-fold GroupKFold (seed 11) and chronological holdout (14,149 station-months), overdispersion diagnostics, OOF decile calibration, and full-sample coefficients.
- **Model Validation (`/validation`)**: Complete Azure ML parity audit from `parity_report.md` (overall verdict: **IDENTICAL**, max coefficient diff `2.280e-12`, Spearman ranking agreement `1.000000`, max rank shift `1`).
- **Methodology (`/methodology`)**: Data processing, frequency weighting, model specifications, GroupKFold & chronological holdout design, O/E definitions, and documented limitations.

## Data Architecture

Large Parquet files (`azure_oof_*.parquet`, `azure_station_day_oof.parquet`) are **never** loaded into browser memory. Instead, `scripts/prepare_data.py` preprocesses the validated Azure ML output files at the repository root into compact static JSON assets under `public/data/`:

- `public/data/overview.json` (~22 KB)
- `public/data/models.json` (~38 KB)
- `public/data/validation.json` (~8 KB)
- `public/data/stations.json` (~3.2 MB, loaded only on `/stations`)
- `public/data/station_days/chunk_00.json`..`chunk_63.json` (sharded daily station series fetched on demand when opening a station detail view)

No database, backend server, or secret environment variables are required.

## Local Development

### 1. (Optional) Regenerate Dashboard Data

Requires Python 3.10+ with `pandas`, `numpy`, and `pyarrow`:

```bash
python scripts/prepare_data.py
```

### 2. Install & Run Next.js

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### 3. Production Build

```bash
npm run build
npm start
```

## Deploying to Vercel via GitHub

1. Push this repository (including `public/data/`, `src/`, `package.json`, and `scripts/prepare_data.py`) to GitHub (`https://github.com/Mahe243/iet-ml`).
2. Sign in to [Vercel](https://vercel.com) and click **Add New → Project**.
3. Import the `Mahe243/iet-ml` GitHub repository.
4. Keep the default **Next.js** framework preset (`npm run build`, output `.next`). No environment variables or secrets are needed.
5. Click **Deploy**. Every subsequent push to `main` will automatically trigger a production deployment.
