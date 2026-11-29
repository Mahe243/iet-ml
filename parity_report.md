# Azure ML parity check

Reference: the accepted Phase 3 revision (`phase3r_*`). Azure run environment:


| python | platform | numpy | pandas | duckdb | scipy |
|---|---|---|---|---|---|
| 3.13.18 | Linux-6.8.0-1070-azure-x86_64-with-glibc2.35 | 2.5.3 | 3.0.5 | 2.0.1 | 1.18.1 |

Reference environment: Python 3.13.18, numpy 2.5.3, pandas 3.0.5, duckdb 2.0.1, scipy 1.18.1 on Linux x86-64.



## 1. Model coefficients, by fold

| specification | status | max abs diff | term |
|---|---|---|---|
| interaction_nb2 | IDENTICAL | 2.280e-12 | hour_07_x_july (fold 3) |
| interaction_poisson | IDENTICAL | 1.894e-12 | intercept (fold 3) |
| additive_nb2 | IDENTICAL | 1.574e-12 | intercept (fold 2) |

Coefficients are compared term by term and fold by fold. A column
mismatch would mean the design matrix itself differs - most likely a
different site-category set reaching the reference level, which would
invalidate every other comparison below and must be fixed first.


## 2. NB2 dispersion

| specification | fold | azure | reference | abs diff |
|---|---|---|---|---|
| additive_nb2 | 0 | 2.016999 | 2.016999 | 7.105e-15 |
| additive_nb2 | 1 | 2.045651 | 2.045651 | 1.421e-14 |
| additive_nb2 | 2 | 2.022390 | 2.022390 | 4.441e-16 |
| additive_nb2 | 3 | 2.025739 | 2.025739 | 1.465e-14 |
| additive_nb2 | 4 | 1.976708 | 1.976708 | 0.000e+00 |
| interaction_nb2 | 0 | 1.865655 | 1.865655 | 9.441e-13 |
| interaction_nb2 | 1 | 1.894936 | 1.894936 | 1.117e-12 |
| interaction_nb2 | 2 | 1.870118 | 1.870118 | 9.606e-13 |
| interaction_nb2 | 3 | 1.872230 | 1.872230 | 9.566e-13 |
| interaction_nb2 | 4 | 1.827046 | 1.827046 | 7.834e-13 |

**Expected tolerance is looser here than for coefficients.** Alpha is
found by a bounded scalar search with `xatol = 5e-3` in log-alpha, so a
difference of order 1e-3 in alpha is the search tolerance, not an error.
Differences larger than about 1e-2 would indicate a genuinely different
profile likelihood - i.e. different training rows in the fold.


## 3. Out-of-fold predictions

| rows compared | rows unmatched | max abs diff | max rel diff | mean abs diff |
|---|---|---|---|---|
| 406,466 | 0 | 1.238e-11 | 2.391e-12 | 1.927e-13 |

Every aggregation key matched, so the two runs scored exactly the
same station-months with the same exposure and the same observed
counts. Predictions are compared on the shared keys.


## 4. GroupKFold metrics

| specification | metric | azure | reference | rel diff |
|---|---|---|---|---|
| additive_nb2 | mae | 0.836437 | 0.836437 | 6.371e-15 |
| additive_nb2 | rmse | 2.281372 | 2.281372 | 1.732e-14 |
| additive_nb2 | mean_poisson_deviance | 1.530132 | 1.530132 | 4.353e-15 |
| interaction_nb2 | mae | 0.820379 | 0.820379 | 1.353e-16 |
| interaction_nb2 | rmse | 2.268887 | 2.268887 | 2.936e-15 |
| interaction_nb2 | mean_poisson_deviance | 1.485824 | 1.485824 | 1.644e-15 |
| interaction_poisson | mae | 0.819256 | 0.819256 | 3.659e-15 |
| interaction_poisson | rmse | 2.214014 | 2.214014 | 6.017e-16 |
| interaction_poisson | mean_poisson_deviance | 1.462778 | 1.462778 | 9.108e-16 |


## 5. Chronological holdout

| specification | metric | azure | reference | rel diff |
|---|---|---|---|---|
| baseline_station_mean | mae | 0.732447 | 0.732447 | 0.000e+00 |
| baseline_station_mean | rmse | 2.002245 | 2.002245 | 0.000e+00 |
| baseline_station_mean | mean_poisson_deviance | 1.217256 | 1.217256 | 0.000e+00 |
| additive_nb2 | mae | 0.809056 | 0.809056 | 1.647e-15 |
| additive_nb2 | rmse | 2.170438 | 2.170438 | 1.044e-14 |
| additive_nb2 | mean_poisson_deviance | 1.445340 | 1.445340 | 3.994e-15 |
| interaction_nb2 | mae | 0.787564 | 0.787564 | 4.878e-14 |
| interaction_nb2 | rmse | 2.141422 | 2.141422 | 2.779e-14 |
| interaction_nb2 | mean_poisson_deviance | 1.384293 | 1.384293 | 3.898e-14 |
| interaction_poisson | mae | 0.790237 | 0.790237 | 6.463e-15 |
| interaction_poisson | rmse | 2.091342 | 2.091342 | 2.761e-15 |
| interaction_poisson | mean_poisson_deviance | 1.370399 | 1.370399 | 1.134e-15 |

Training-eligible station-months scored: Azure **14,149**, reference **14,149**.


## 6. Station-level O/E rankings

| stations compared | Spearman | mean abs rank shift | max abs rank shift | max rel O/E diff | observed counts identical |
|---|---|---|---|---|---|
| 8,506 | 1.000000 | 0.00 | 1 | 1.938e-12 | True |

Observed counts come straight from the panel and involve no model, so
if they are not identical the input data differs and nothing else in
this report is meaningful. Expected values depend on the fitted
coefficients, so they inherit the coefficient differences in §1.

The ranking is the business output, so the Spearman correlation and the
rank shift matter more than the ratio's last decimal place: a run that
differs in the 8th decimal but ranks every station identically is a
successful reproduction.


## Summary

| quantity | max_difference | verdict | likely_cause |
|---|---|---|---|
| Coefficients (all folds, all specs) | 2.280e-12 | IDENTICAL | within solver tolerance |
| NB2 alpha by fold | 1.117e-12 | IDENTICAL | within solver tolerance |
| Out-of-fold predictions (relative) | 2.391e-12 | IDENTICAL | within solver tolerance |
| GroupKFold mean metrics | 1.732e-14 | IDENTICAL | within solver tolerance |
| Chronological metrics | 4.878e-14 | IDENTICAL | within solver tolerance |
| Station O/E (relative) | 1.938e-12 | IDENTICAL | within solver tolerance |

**Overall verdict: IDENTICAL.**


### How to read a difference rather than suppress it

| If this differs | It means | What to check |
|---|---|---|
| Observed counts or matched keys | The input data is not the same | Panel file identity; any day or station filter |
| Design matrix columns | Category levels differ | Site-category set and the reference level |
| Alpha only, by ~1e-3 | Nothing - that is the search tolerance | Nothing |
| Coefficients by ~1e-5 and alpha by ~1e-5 together | The alpha search bracket differs | `--alpha-start`; see the note below |
| Coefficients by ~1e-7 alone | BLAS summation order | Nothing; this does not move rankings |
| Coefficients by >1e-3 | A real numerical difference | Library versions; thread count; convergence |
| Metrics but not coefficients | Different test rows | Fold seed must be 11, n_splits 5 |
| O/E Spearman below ~0.999 | A real change in the business output | Investigate before using the Azure ranking |

### The one difference measured locally, and its cause

Running this package against the reference with `--alpha-start 1.87` instead of the
default `2.017838` produced: fold alphas differing by up to 8.7e-04, coefficients by
up to 6.8e-05, out-of-fold predictions by 4.3e-05 relative, metrics by 2.2e-06, and
station O/E by 2.0e-05 relative - with a **Spearman of 1.000000 and a maximum rank
shift of 2 places**. Centring the bracket where the reference centred it brings the
fold-0 alpha to within 2.8e-12.

So a SMALL verdict on alpha *and* coefficients together, with metrics and rankings
essentially unmoved, points at the bracket rather than at anything structural. Check
`--alpha-start` before investigating further.

Differences are to be explained, not tuned away. If a difference is MATERIAL, the
Azure results should not replace the reference results until the cause is found.

