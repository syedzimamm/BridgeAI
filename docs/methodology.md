# Research methodology

## Engineering audit

| Area | Recovered project | Upgrade |
|---|---|---|
| Repository and delivery | GitHub exposed a README, root config, ZIP and Git bundle. The application source was nested inside the archives. | Restored source paths for direct checkout and review. Preserved the historical archives. |
| Ingestion | Verified official labels, units, duplicate identities, deterministic sampling and SQLite provenance. | Checked the original archive hash, recreated the original sample, and excluded its 20,000 IDs before drawing fresh rows. |
| ML | Two candidates, four splits, sigmoid calibration, one grid-independent cutoff, low Poor recall. | Ten bounded scikit-learn configurations, six partitions, three calibration options and a training-independent cutoff grid. |
| Evaluation workflow | Fixed calibration and importance charts; no simulator or threshold-linked plots. | Separate simulator and fixed results, comparison charts, inference form, feature names and subgroup counts. |
| API performance | Model deserialization occurred on each prediction. Evaluation metadata was reread each request. | Cache immutable files by modification time. Slider interactions use precomputed data and make zero inference requests. |
| Application strengths | PDF validation, common coordinate system, regression tests, persistent edits and exports, paginated inventory. | Retained those entry points and added coverage for research logic and model workflows. |
| Demo risks | Empty states before provisioning, original metadata with low recall, bundle-only checkout. | Documented setup, real scores, a fixed threshold experiment and a backup presentation. |

## Population and data quality

The study uses the official FHWA 2025 delimited archive. The file SHA-256 is `4c54c1fb2455ce427f66b2ec306d9aa1665df006c86291cebbe9d8ac8ec54f88`. Comma-delimited rows use a single-quote qualifier. Dimensions already use metres. The documented label is verified against the minimum applicable condition rating. The feature allowlist excludes ratings and condition labels entirely. The original parser preserves leading zeros, rejects malformed row schemas and official-label mismatches, and excludes every occurrence of a duplicate state/structure ID.

| Condition | Original eligible frame | Fresh frame after exclusion | Fresh sample |
|---|---:|---:|---:|
| Poor | 41,684 | 31,684 | 15,000 |
| Fair | 309,727 | 304,727 | 17,500 |
| Good | 272,778 | 267,778 | 17,500 |

The original 20,000-record draw was reconstructed from sorted IDs, `random.Random(42)` and the original Poor/Fair/Good traversal. A direct comparison of saved ID lists provides an additional verification when both split artifacts are available. The new draw uses seed 57. Per-row provenance includes archive member and row number. The eight raw positions are age in years, structure length, deck width, maximum span, average daily traffic, main spans, material code and design code. Ingestion rejects negative and non-finite numeric values and treats out-of-range build years as missing. In model fitting, blank codes are missing categories and missing numeric values are median-imputed with missing indicators. The validation checks do not amount to a comprehensive code-by-code FHWA data quality review.

Derived candidates add length per main span, length-to-width ratio, maximum span-to-length ratio, `log1p(ADT)` and ADT per metre of width. Undefined ratios become missing inputs to the fitted imputer. No identifier, state, inspection rating, official classification, future measurement or database-derived target proxy enters the estimator.

## Evaluation protocol

| Partition | Size | Role |
|---|---:|---|
| Fit | 25,000 | Fit preprocessors and estimators |
| Candidate validation | 5,000 | Rank estimators by weighted average precision |
| Calibration fit | 5,000 | Fit sigmoid and isotonic mappings on frozen model scores |
| Calibration selection | 5,000 | Choose among raw, sigmoid and isotonic scores by Brier loss |
| Threshold selection | 5,000 | Compare valid cutoffs from 0.00 to 1.00 and lock the best weighted F1 |
| Final test | 5,000 | Score fixed decisions, baselines and feature importance |

The single population consists of one 2025 row per unique bridge ID. Splits are deterministic (seed 42 onward) and stratify Poor vs. non-Poor. Inverse inclusion weights reflect original condition strata in the remaining sampling frame. Raw counts describe the deliberately oversampled sample. The held-out matrix rows are actual non-Poor and Poor, and its columns are predicted non-Poor and Poor. A route or owner network may contain correlated bridge designs. The protocol evaluates a fresh cross-section and does not have geographic-block or temporal train/test separation.

The search was a fixed, two-thread comparison of ten candidates and took about 86 seconds on the verification machine. Seven baselines covered dummy majority, dummy weighted prior, logistic regression, a constrained tree, the original Random Forest estimator configuration, Extra Trees and histogram gradient boosting. Three additional configurations varied derived features, forest tree count/leaf size/feature subsampling, or boosting leaf count/rate and regularization. Calibration retained raw model scores because their Brier loss was lowest on the calibration-selection split. Compare the original estimator configuration using the new split and shared preprocessing. Compare the archival run separately because it had a different test sample and class prevalence.

Average precision weights precision by recall increments across cutoffs. The majority reference for the PR curve is the positive prevalence. Weighted precision is undefined with zero predicted positives. F1 is zero in that case when positives exist. Logs and probabilities are evaluated separately from thresholded labels. At the locked 0.18 cutoff, the raw test matrix was `[[3216, 284], [825, 675]]`. The corresponding unweighted accuracy, precision and AP have a different interpretation because 30% of these records were sampled as Poor.

Run `python -m ml.evaluate --bootstrap` to obtain percentile intervals from 300 stratified resamples at the locked cutoff. These describe sampling variation within this evaluation frame. They do not capture selection uncertainty, geographic dependence or probability drift.

## Scope of experiment

The importer supports profiles of 20,000, 50,000 and 100,000 fresh records. This report was measured on 50,000. Changing the sampling seed or target size creates a different cohort and requires a separate database and preplanned evaluation. A valid sample-size ablation should preserve a common locked evaluation partition and vary only the fit rows. External boosted estimators, expanded inventory-only inputs, SHAP and longitudinal forecasts are outside the measured experiment. The installation has no additional third-party dependencies.

## Reproduced archived metrics

The original Random Forest at cutoff 0.50 had 93.56% weighted accuracy, 54.99% balanced accuracy, 60.98% precision, 10.45% recall, 17.84% F1, 30.06% average precision, 0.846 ROC AUC and 0.05471 Brier loss. Recalculation used the original saved 4,000-row prediction array. Independently retraining that exact archived snapshot was outside this run. Use the same-cohort comparison in the README to assess relative performance on fresh records.
