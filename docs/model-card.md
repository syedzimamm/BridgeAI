# Model card

**Model.** Random Forest with five derived geometry and traffic features, selected from ten candidates by weighted validation average precision. The original eight raw inputs remain the inference contract. The 200-tree forest uses a minimum leaf size of eight and 0.65 feature subsampling. Raw probabilities were selected over sigmoid and isotonic by Brier score on a separate calibration-selection set.

**Target and population.** Binary classification of recorded FHWA 2025 Poor condition in a fresh cross-section of the eligible remaining inventory. Poor is determined by the original FHWA condition rating rule. The fresh sample excludes all original experiment IDs. See the [methodology](methodology.md) for source, class counts, weights and the six independent partitions.

**Intended use.** Research demos, model discrimination and calibration experiments, and discussion of document-review workflows. Pass eight confirmed inventory-compatible inputs with metre dimensions. Estimates refer to an association with the recorded category. Uploaded plans and their extracted findings do not enter training.

**Test outcomes.** The locked 0.18 cutoff yielded weighted accuracy 89.07%, balanced accuracy 68.26%, precision 22.66%, recall 45.00%, F1 30.15%, average precision 21.48%, ROC AUC 0.836 and Brier 0.04586 on 5,000 previously unseen 2025 records. The same model at 0.50 yielded accuracy 94.63% and recall 4.60%. The majority baseline yielded 94.76% accuracy and zero recall. At the same 0.50 cutoff, the refitted previous Random Forest had 21.99% average precision and lower Brier performance. See [evaluation.json](evaluation.json) for weighted and raw results and for the fixed baseline comparison.

**Interpretation.** Lowering the cutoff trades precision for recall. Under the research operating point, the model misses 55% of Poor records in this holdout and merits no safety clearance role. The sample reflects a single vintage, with omitted maintenance histories, material degradation and inspection practices. Population weights do not resolve geographic dependence or temporal shift. Subgroup rates suppress cells with insufficient records.

**Explainability.** Permutation importance measures average precision lost after shuffling one input. It describes reliance by this fitted estimator and can be affected by correlated inputs. The app reports global importance only.

**Artifacts.** Rebuild with `python -m ml.train` following verified research ingestion. `data/model` contains local joblib artifacts, split IDs, feature schema, evaluation reports and threshold/test prediction arrays. The archived original results are in [evaluation-legacy.json](evaluation-legacy.json).
