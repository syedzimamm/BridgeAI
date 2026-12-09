# BridgeAI interview guide

## Shared Spectrum Company · 10-minute presentation

| Time | Show | Explain |
|---|---|---|
| 0:00–0:45 | Overview | “BridgeAI has two workflows. It traces conflicts in engineering drawings, and it tests how well bridge inventory characteristics predict a recorded Poor condition.” |
| 0:45–1:30 | Bridge database | “Recorded condition is useful research evidence. Drawing conflicts and model scores answer distinct questions, so the app keeps them separate.” |
| 1:30–3:00 | Methodology and inventory counts | Explain how the official archive becomes SQLite rows, why all duplicate identities are removed, why eight raw inputs are allowed, and how 20,000 earlier sample IDs were excluded. |
| 3:00–4:30 | Comparisons | Compare a dummy model, logistic regression, Random Forest and boosting. Show the selection criterion, six split roles and calibration choice. |
| 4:30–6:00 | Summary and fixed comparison | Report 94.63% accuracy and 4.60% recall at 0.50. The majority baseline's 94.76% accuracy illustrates imbalance. The selected model's held-out AP trails the previous forest configuration by about 0.5 percentage points. |
| 6:00–7:15 | Threshold tab | Reset to 0.50, then select 0.18. Ask the interviewer to watch the plotted marker and the false-negative/false-positive counts. Visit the Summary tab to show it stays fixed. |
| 7:15–8:15 | Analyze Plans and Reports | Upload the included synthetic plan, jump to the conflicting dimension on page 2, update the finding and show the report exports. |
| 8:15–9:15 | Architecture | Trace one upload request and one inference request. Explain why training is offline, how local storage preserves reports, and why the slider needs no round trip. |
| 9:15–10:00 | Limitations | “At the research cutoff we caught 45% of Poor records with 22.66% precision. I would use a geography or time holdout and test richer defensible inputs before making stronger claims.” |

Before presenting, provision the model using the README. Rehearse on the included sample PDF. Keep a local copy of [evaluation.json](evaluation.json), the [architecture diagram](architecture.md), the [verified threshold screenshot](threshold-simulator.jpg), and the [original evidence-review screenshot](review.png) for an offline backup. Explain the model's measured operating point from the fixed table rather than improvising on the test set. If presenting screenshots, identify which version they capture and distinguish live interactions from recorded output.

## What to study in the source

| Component | Simple explanation | Technical explanation and short excerpt |
|---|---|---|
| Ingestion | Read official rows, verify them, keep one traceable identity per bridge. | `scripts/ingest_nbi.py` → `rows`, `classify`, `exclude_legacy_sample`, `ingest`. `r["BRIDGE_CONDITION"] != label[0]` detects divergent source labels. |
| Features | Score eight inputs that can be supplied without an inspection rating. | `ml/features.py` → `validate_features`; `ml/experiments.py` → `geometry`, `pipeline`. `result["span_length_ratio"] = result["max_span_m"] / length` adds a defined ratio where length is positive. |
| Partitions | Give each dataset split one job and protect the final result. | `ml/train.py` → `partition`, `trials`, `calibrate`. `winner = max(results, key=lambda name: results[name]["pr_auc"])` uses model-selection results only. |
| Model | A forest averages votes from trees that see different samples and feature choices. | `ml/experiments.py` → `tuning_candidates`. The selected forest uses `n_estimators=200`, `min_samples_leaf=8` and `max_features=0.65`. |
| Threshold | Set the minimum score needed to flag a bridge. | `ml/evaluate.py` → `operating_metrics`; `ml/train.py` → `threshold_sweep`. `predicted = probability >= threshold` makes the boundary inclusive. |
| Evaluation UI | A slider looks up results for the chosen cutoff. | `frontend/components/model/ThresholdLab.tsx` → `ThresholdLab`. `const point = data.sweep[step]` gives the chart marker and raw confusion matrix from the same data. |
| Runtime API | Requests have a defined schema, and models load locally. | `backend/main.py` → `model_predict`, `model_evaluation`; `backend/inference.py` → `score`, `load_model`. `load_model(artifact, artifact.stat().st_mtime_ns)` lets a new file invalidate the process cache. |
| PDF review | Extract document evidence and put the controls next to the page. | `backend/documents.py` → `canonical_pdf`, `inspect`, `annotated_pdf`; `frontend/components/Viewer.tsx` renders normalized boxes. `pdf = canonical_pdf(content, file.content_type)` precedes extraction in the upload route. |
| Runtime setup | Two local services share an HTTP API. The backend owns persistent files. | `docker-compose.yml`, both Dockerfiles and `.github/workflows/ci.yml`. `bridge-data:/app/data` persists generated data across normal restarts. |

## Engineering questions and answers

1. **What does BridgeAI do?** It combines traceable document review with research classification of recorded FHWA condition.
2. **Why put both workflows in the same app?** Reviewers can move between document evidence and inventory context while seeing how each result was produced.
3. **Where do training labels come from?** The official 2025 inventory condition field, verified against the applicable inspection ratings.
4. **What is the row identity?** State code plus the source structure number, including leading zeros.
5. **How do duplicate identities work?** Every conflicting occurrence is excluded. The importer records excluded IDs in source provenance.
6. **How did you verify the data download?** Hash the actual ZIP, validate headers and labels, and retain the archive member and row number for every sampled bridge.
7. **Which inputs are allowed?** Age, length, deck width, maximum span, ADT, main spans, material and design. Derived ratios are computed from those values.
8. **Why impute missing values?** Many estimators require a complete numeric matrix. The imputer learns training medians, and missingness indicators preserve information about missing fields.
9. **Why does the prediction form require all eight values?** It narrows the inference workflow to complete, confirmed inputs. The training imputer handles incomplete inventory measurements under the measured protocol.
10. **What is leakage in this experiment?** A feature or preprocessing step that gives the model information from its evaluation labels or records it should never see. Ratings, labels, identifiers and evaluation data are excluded from feature fitting.
11. **How is the holdout genuinely new?** Reconstruct and remove the earlier 20,000 IDs before sampling. A direct saved-ID comparison returned zero overlap.
12. **Why six partitions?** Estimator fitting, estimator choice, probability mapping fit, mapping choice, cutoff choice and final score each have disjoint roles.
13. **How does Random Forest work?** Fit many decision trees against randomized bootstrap samples and candidate features. Average their scores to reduce variance.
14. **What does gradient boosting do differently?** It adds trees sequentially to improve a differentiable loss. Histogram bins reduce split-search cost.
15. **Why use a dummy model at all?** It exposes how a common class drives accuracy. The weighted majority baseline reached 94.76% while missing every Poor record.
16. **Why inverse inclusion weights?** The dataset intentionally includes many Poor records for learning and comparison. Weights restore the relative mass of each condition in the remaining sampling frame.
17. **What does precision mean?** Among weighted flagged records, the fraction whose recorded label is Poor.
18. **What does recall mean?** Among weighted records with recorded Poor condition, the fraction flagged.
19. **Why report F1?** It combines precision and recall through a harmonic mean and penalizes a poor value in either.
20. **What does average precision add?** It summarizes precision across the recall range and helps compare rankings when positives are rare.
21. **Why show ROC AUC as well?** It summarizes discrimination across cutoffs. AP and precision show how that ranking behaves when Poor records are uncommon.
22. **Why was this forest selected?** It won on validation AP. Its final AP was slightly below the earlier configuration refitted on the same partition, a reason to report both.
23. **Did 97% happen?** No. At the common 0.50 cutoff, accuracy was 94.63%. The research cutoff achieved 89.07% accuracy with much higher recall.
24. **How was the research cutoff picked?** Lock the 0.01-step value with the highest weighted F1 on the dedicated selection partition, then score the separate test once.
25. **Why let the user move the cutoff?** It exposes the precision/recall tradeoff. The slider uses selection data and the fixed test numbers stay separate.
26. **What does calibration mean?** Among records with similar predicted scores, compare the average score with the observed weighted Poor rate. Brier score is mean squared probability error.
27. **Did sigmoid or isotonic help?** Neither had the lowest Brier loss on the calibration-selection data. Raw scores were retained. Sparse high-score bins remain uncertain.
28. **What does global importance tell you?** How much held-out average precision falls when a particular field is shuffled in the test data. It measures predictive reliance under the observed feature mix.
29. **Can you explain a single score?** The interface explains the feature contract and global importance. Individual attribution would require separate implementation and validation.
30. **Why not run live training when the slider moves?** Prediction scores already exist. A table lookup provides exact results at each supported grid point with no retraining or API requests.
31. **What could make the application slow at scale?** Synchronous PDF extraction and expensive queries over larger inventories. Page-limited map results and immutable artifact caches address the current read paths.
32. **How do you keep annotations aligned?** Canonicalize PDF orientation and use normalized boxes relative to the same page coordinates for extraction, frontend overlays and export.
33. **What is persisted?** Inventory and inspection records, source provenance, review findings, their state, model versions, canonical uploads and generated artifacts.
34. **How would you validate across locations or years?** Hold out geography or time, reconcile stable bridge keys, guard against look-ahead, and use schema crosswalks before comparing vintages.
35. **What claims would you avoid in a safety discussion?** Explain measured inventory association and document conflicts. Quantifying structural safety, collapse probability, load capacity or code compliance requires independent engineering evidence.
36. **What did you implement yourself?** Describe your actual role on the original BridgeAI project and name the parts you personally reviewed. Identify the fresh experiment, dashboard and documentation changes as AI-assisted where appropriate.

## Personal rehearsal

This repository preserves the original project and includes AI-assisted upgrades to the experiment, evaluation API, dashboard, tests and interview materials. Confirm your own contribution history before presenting. A credible walkthrough starts by explaining `exclude_legacy_sample`, predicting what the confusion matrix will do when the cutoff falls, and demonstrating how a document finding traces back to a page and box.
