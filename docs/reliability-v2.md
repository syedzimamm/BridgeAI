# BridgeAI reliability study

## Start a separate instance on Windows

Extract the research branch and open PowerShell in the folder containing compose.research.yaml. Ignore the old nested source ZIP. Docker Desktop must be running.

```powershell
.\start-research.cmd
# Or pass a different local copy
.\start-research.cmd "D:\data\2025Del.zip"
```

The default archive is %USERPROFILE%\Downloads\d4-2025del.zip. The script builds an isolated project called bridgeai-v2, verifies the original saved scores if the expected bridge-ai_bridge-data volume exists, copies the archive to the new container and imports a new sample. A failed audit stops the script. It never trains in the original volume. Rerunning after training audits and reuses the research artifact. Open http://localhost:3010/model and http://localhost:8010/docs. Existing documents stay in the original project on port 3000.

Use `docker compose -p bridgeai-v2 -f compose.research.yaml stop` to stop only this instance. Do not remove volumes. For a separate experiment choose a new Compose project and stop the other research instance first to release its ports. The launcher targets the fixed bridgeai-v2 name.

## Manual equivalent for a new experiment

```sh
docker compose -p bridgeai-v2 -f compose.research.yaml up --build -d --wait
docker compose -p bridgeai-v2 -f compose.research.yaml cp ./2025Del.zip backend:/tmp/2025Del.zip
docker compose -p bridgeai-v2 -f compose.research.yaml exec backend python -m scripts.ingest_nbi --archive /tmp/2025Del.zip --research-size 20000 --seed 83 --independent
docker compose -p bridgeai-v2 -f compose.research.yaml exec backend python -m ml.train --trials 4
docker compose -p bridgeai-v2 -f compose.research.yaml exec backend python -m scripts.audit_baseline
```

The [FHWA annual inventory](https://www.fhwa.dot.gov/bridge/nbi/nbi_data.cfm) is the source. A [DataLumos mirror](https://www.datalumos.org/datalumos/project/238722/version/V2/view?path=/datalumos/238722/fcr:versions/V2/fwha_nbi/2025/d4-2025del.zip&type=file) is only usable if its bytes match SHA-256 `4c54c1fb2455ce427f66b2ec306d9aa1665df006c86291cebbe9d8ac8ec54f88`. Do not disable digest checks. A timeout means the benchmark lacks its input.

## Archived measurements

These values come directly from [legacy](evaluation-legacy.json) and [seed 57](evaluation.json) reports. No new execution is implied.

| Cohort and model | Precision | Recall | F1 | AP | Brier |
|---|---:|---:|---:|---:|---:|
| Original forest, seed 42, 0.50 | 0.60978 | 0.10450 | 0.17842 | 0.30060 | 0.05471 |
| Refit original forest on seed 57, 0.50 | 0.37080 | 0.05467 | 0.09529 | 0.21985 | 0.04620 |
| Derived forest on seed 57, 0.18 | 0.22664 | 0.45000 | 0.30146 | 0.21481 | 0.04586 |

The derived forest won on validation but lost held-out AP to the refit control. The lower cutoff changes recall. Sample prevalence and weights differ across studies. The archived results do not justify replacing a deployed model. No independent results are claimed until measured. The archive cannot reproduce individual probabilities from aggregate scores alone.

| Seed 57 validation model | Weighted AP |
|---|---:|
| majority | 0.05244 |
| class_prior | 0.05244 |
| logistic_regression | 0.23177 |
| decision_tree | 0.21726 |
| previous_random_forest | 0.27323 |
| extra_trees | 0.27022 |
| hist_gradient_boosting | 0.26804 |
| forest_derived | 0.27832 |
| boosting_31_leaves | 0.26239 |
| boosting_63_leaves | 0.24606 |

## Protocol and interpretation

Exclude ambiguous IDs, recreate the original 20,000 and subsequent 50,000 samples in sequence, then draw 6,000 Poor, 7,000 Fair and 7,000 Good bridges from the remainder. Use inverse sampling probabilities for that remaining frame. There is no oversampling before splitting. The independent flag protects against these two known studies only. Changing seeds can overlap other experiments.

Use unique sorted IDs, stratify by Poor status, split 50% for fitting and 10% each for candidate validation, fitting calibrators, picking calibration, setting the cutoff, and final evaluation. Optional Optuna search ranks three tree families by mean weighted AP in three state-disjoint fit folds, then tunes two. Geographic folds are internal model selection, not an independent geographic test. Retain the original forest recipe unless the challenger wins validation AP and improves calibrated selection AP without increasing Brier. Choose each cutoff by F1 on the threshold partition. Inspect the locked final comparison once. Review results before promoting anything. A research winner is local to its own instance.

Inputs remain age, length, deck width, longest span, daily traffic, main span count, material and design. Derive geometry and traffic ratios inside pipelines with fit-only imputation. Compare age times log(1 + traffic) and longest-to-mean span ratio against an otherwise matched forest. These are proxies. Truck fraction, climate, flooding, repairs and inspection trends lack validated document equivalents. Component ratings define the target and cannot be inputs.

Report weighted precision, recall, F1, balanced accuracy, MCC, AP, ROC AUC, Brier, ten-bin weighted absolute calibration gap and missed-positive rate. Matrix counts are raw. Bootstrap intervals condition on the fitted predictor and cutoff, resampling within label and weight strata. They omit spatial dependence and retraining variance. Small subgroup estimates are suppressed. Treat high scores as associations with reported Poor status. Never infer collapse, future deterioration or safety certification.

Historical ASCII vintages exist. Only 2025 has a verified loader here. Future work needs annual schema and unit checks, stable state plus structure IDs, reconciliation of replacements and retirements, dated inspection changes, and later-year testing with bridge-level separation. Repeated ratings can reflect the same inspection. No transition labels were generated.

## API and dashboard

POST /api/model/predict optionally returns explanation with a reference, reference probability and eight additive contributions. The first complete fit row supplies the reference. All 256 subsets are evaluated in one batch. Changing the reference changes the attribution and mixed inputs can be implausible. Older bundles omit this field. Document scoring stays on its existing path. Global importance uses permutation AP loss. No causal or pairwise interaction claims.

GET /api/model/metrics includes the selection record, search log, intervals, source metadata and validation scores. GET /api/model/evaluation includes incumbent_test at its own cutoff alongside the unchanged fixed 0.50 table. Predictions, splits, thresholds, JSON summaries and versioned joblib files stay in the data volume. The model page supports cutoff exploration, subgroup tables, calibration, signed contribution bars and model comparisons. The overview uses a decorative elevation drawing independent of inventory measurements.

## Dependency decisions

- Existing CPU scikit-learn remains the default. Only the research build adds Optuna 4.5.0 (MIT). The optional --external flag requires separately installed XGBoost, LightGBM and CatBoost in both training and serving environments. Those adapters are experimental. Verify package versions, licenses and CPU wheels before adoption. No external booster result is assumed.
- AutoGluon, FLAML and TabPFN would duplicate search or require heavier runtime and model assets. Featuretools and Feature-engine add little for eight fields. Cleanlab cannot adjudicate engineering labels. Imbalanced-learn resampling could distort calibrated prevalence.
- Exact Shapley enumeration avoids a SHAP runtime dependency. Interpret, MAPIE and Evidently are deferred until there is a justified additive model, coverage study or monitoring stream. Local JSON and hashes avoid MLflow and DVC services. No demonstrated bottleneck warrants Polars, DuckDB or ONNX.
- State codes support grouped splits without GeoPandas, H3 or PySAL. Existing Leaflet and Recharts cover the views. MapLibre, deck.gl, D3 and React Flow would duplicate rendering. GSAP, Motion, Lenis, Scrollama and React Bits are unnecessary for native controls and reduced-motion CSS. No third-party demo code is bundled.

## Checks

Run `ruff check backend ml scripts tests`, `pytest -q` and both Compose config checks. In frontend run `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. The browser job exercises the sample PDF and navigation. The research job additionally requires a verified download. Synthetic training and artifact tests check software behavior only.

[Verification run for 622a610](https://github.com/syedzimamm/BridgeAI/actions/runs/49733252255) passed the backend (35 passed, two skipped), both Compose configuration checks, frontend lint, typecheck, three unit tests, production build and browser job. [The preceding run](https://github.com/syedzimamm/BridgeAI/actions/runs/49733069717) hit a connection timeout at the official archive step. The independent benchmark and Windows launcher remain unverified on real inventory data.
