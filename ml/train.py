"""Train and evaluate an eight-input Poor-condition classifier on fresh FHWA records."""

import argparse
import hashlib
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import perf_counter

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.frozen import FrozenEstimator
from sklearn.inspection import permutation_importance
from sklearn.metrics import precision_recall_curve, roc_curve
from sklearn.model_selection import train_test_split
from sqlalchemy import select
from threadpoolctl import threadpool_limits

from backend.db import DATA, bridges, connect, models, now, provenance, samples
from ml.evaluate import confidence_intervals, evaluate, operating_metrics
from ml.challenge import external_candidates, spatial_search
from ml.experiments import JOBS, SEED, baseline_candidates, pipeline, tuning_candidates
from ml.features import CATEGORICAL, FEATURES, NUMERIC

PARTITIONS = ("train", "validation", "calibration", "calibration_selection", "threshold", "test")


def partition(labels):
    # Each successive split removes an equal tenth of the full sample. IDs are unique and sorted before splitting.
    fit, remaining = train_test_split(np.arange(len(labels)), test_size=0.5, random_state=SEED, stratify=labels)
    result = {"train": fit}
    for i, name in enumerate(PARTITIONS[1:-1]):
        remaining, subset = train_test_split(
            remaining, test_size=len(labels) // 10, random_state=SEED + i + 1, stratify=labels.iloc[remaining]
        )
        result[name] = subset
    result["test"] = remaining
    return result


def threshold_sweep(y, probability, weights):
    return [
        dict(threshold=step / 100, **operating_metrics(np.asarray(y), probability, np.asarray(weights), step / 100))
        for step in range(101)
    ]


def curves(y, probability, weights):
    precision, recall, thresholds = precision_recall_curve(y, probability, sample_weight=weights)
    fpr, tpr, _ = roc_curve(y, probability, sample_weight=weights)
    return dict(
        pr=[
            dict(
                recall=float(r),
                precision=float(p),
                threshold=float(thresholds[i]) if i < len(thresholds) else None,
                f1=float(2 * r * p / (r + p)) if i < len(thresholds) and r + p else None,
            )
            for i, (r, p) in enumerate(zip(recall, precision))
        ],
        roc=[dict(fpr=float(f), recall=float(r)) for f, r in zip(fpr, tpr)],
    )


def trials(x, y, weight, fit, val, extra=None):
    results, fitted = {}, {}
    candidates = {**baseline_candidates(), **tuning_candidates(), **(extra or {})}
    for name, (estimator, derived) in candidates.items():
        candidate = pipeline(estimator, derived)
        start = perf_counter()
        candidate.fit(x.iloc[fit], y.iloc[fit], classifier__sample_weight=weight.iloc[fit].to_numpy())
        training = perf_counter() - start
        start = perf_counter()
        scores = candidate.predict_proba(x.iloc[val])[:, 1]
        inference = perf_counter() - start
        results[name] = dict(
            **evaluate(y.iloc[val], scores, weight.iloc[val]),
            training_seconds=training,
            inference_ms_per_1000=inference * 1_000_000 / len(val),
            derived=derived,
            parameters=json.loads(json.dumps(estimator.get_params(), default=str).replace(": NaN", ": null")),
        )
        fitted[name] = candidate
        print(f"{name}: validation AP {results[name]['pr_auc']:.4f} ({training:.1f}s fit)", flush=True)
    winner = max(results, key=lambda name: results[name]["pr_auc"])
    return winner, fitted, results


def calibrate(model, x, y, weight, cal, select_cal):
    options = {"uncalibrated": model}
    for method in ("sigmoid", "isotonic"):
        estimator = CalibratedClassifierCV(FrozenEstimator(model), method=method)
        estimator.fit(x.iloc[cal], y.iloc[cal], sample_weight=weight.iloc[cal].to_numpy())
        options[method] = estimator
    comparison = {
        method: evaluate(y.iloc[select_cal], estimator.predict_proba(x.iloc[select_cal])[:, 1], weight.iloc[select_cal])
        for method, estimator in options.items()
    }
    selected = min(comparison, key=lambda method: comparison[method]["brier"])
    return options[selected], selected, comparison


def subgroups(frame, y, probability, weights, threshold):
    slices = {
        "age_years": pd.cut(frame.age, [-1, 25, 50, 75, np.inf]).astype(str),
        "traffic_adt": pd.cut(frame.adt, [-1, 100, 1000, 10000, np.inf]).astype(str),
        "material_code": frame.material.fillna("Missing"),
        "design_code": frame.design.fillna("Missing"),
        "state_code": frame.state,
    }
    breakdown = {}
    for family, values in slices.items():
        breakdown[family] = {}
        for key in sorted(values.unique()):
            mask = (values == key).to_numpy()
            n, positive = int(mask.sum()), int(y[mask].sum())
            result = None
            if n >= 100 and min(positive, n - positive) >= 15:
                result = operating_metrics(y[mask], probability[mask], weights[mask], threshold)
            breakdown[family][key] = dict(n=n, positive=positive, metrics=result)
    return breakdown


def write_json(path, value):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    temporary.replace(path)


def train(report_path=None, *, budget=0, external=False):
    started = perf_counter()
    engine = connect()
    with engine.connect() as c:
        frame = pd.read_sql(select(bridges, samples.c.inclusion_probability).join(samples).order_by(bridges.c.id), c)
        sources = [dict(row) for row in c.execute(select(provenance)).mappings()]
    if len(frame) < 20000 or frame.id.duplicated().any():
        raise ValueError("Run research ingestion first; at least 20,000 unique bridges are required.")
    if len(sources) != 1 or not json.loads(sources[0]["details"]).get("legacy_sample_excluded"):
        raise ValueError("Use a fresh DATA_DIR and ingest with --research-size to preserve holdout independence.")

    details = json.loads(sources[0]["details"])
    if details.get("study_57_excluded") and (DATA / "model" / "pipeline.joblib").exists():
        raise ValueError("Refusing to replace an existing independent experiment. Use a new DATA_DIR.")
    if (budget or external) and not details.get("study_57_excluded"):
        raise ValueError("Use --independent on a separate research volume for challenger experiments")
    if not 0 <= budget <= 30:
        raise ValueError("Use 0 to 30 trials per family")
    if not frame.inclusion_probability.between(0, 1, inclusive="right").all():
        raise ValueError("Invalid sample inclusion probabilities")
    x = frame[FEATURES].copy()
    x.columns = pd.Index(FEATURES, dtype=object)
    x[CATEGORICAL] = x[CATEGORICAL].replace("", np.nan)
    y = (frame.condition == "Poor").astype(int)
    weight = 1 / frame.inclusion_probability
    split = partition(y)
    fit, val, cal, select_cal, threshold_set, test = (split[name] for name in PARTITIONS)
    with threadpool_limits(limits=JOBS):
        extra = external_candidates() if external else {}
        search = {}
        if budget:
            tuned, search = spatial_search(x.iloc[fit], y.iloc[fit], weight.iloc[fit], frame.state.iloc[fit], budget)
            extra.update(tuned)
        winner, fitted, comparison = trials(x, y, weight, fit, val, extra)
        incumbent = "previous_random_forest"
        if comparison[winner]["pr_auc"] <= comparison[incumbent]["pr_auc"]:
            winner = incumbent
        model, method, calibration_comparison = calibrate(fitted[winner], x, y, weight, cal, select_cal)

        # Require a calibrated win in both ranking and reliability on development data.
        baseline, base_method, base_comparison = calibrate(fitted[incumbent], x, y, weight, cal, select_cal)
        candidate = calibration_comparison[method]
        control = base_comparison[base_method]
        proposed = winner
        if candidate["pr_auc"] <= control["pr_auc"] or candidate["brier"] > control["brier"]:
            winner, model, method, calibration_comparison = incumbent, baseline, base_method, base_comparison
        base_scores = baseline.predict_proba(x.iloc[threshold_set])[:, 1]
        base_sweep = threshold_sweep(y.iloc[threshold_set], base_scores, weight.iloc[threshold_set])
        base_threshold = max(base_sweep, key=lambda point: (point["f1"], point["threshold"]))["threshold"]
        threshold_scores = model.predict_proba(x.iloc[threshold_set])[:, 1]
        y_threshold, w_threshold = y.iloc[threshold_set], weight.iloc[threshold_set]
        sweep = threshold_sweep(y_threshold, threshold_scores, w_threshold)
        # This selection is locked before the final test predictions are computed.
        threshold = max(sweep, key=lambda point: (point["f1"], point["threshold"]))["threshold"]
        explored = {"selected_model": curves(y_threshold, threshold_scores, w_threshold)}
        for name in ("previous_random_forest", "majority"):
            explored[name] = curves(y_threshold, fitted[name].predict_proba(x.iloc[threshold_set])[:, 1], w_threshold)

        probability = model.predict_proba(x.iloc[test])[:, 1]
        y_test, w_test = y.iloc[test], weight.iloc[test]
        evaluation = evaluate(y_test, probability, w_test, threshold)
        final_comparison = {
            name: evaluate(y_test, fitted[name].predict_proba(x.iloc[test])[:, 1], w_test)
            for name in ("majority", "previous_random_forest")
        }
        final_comparison["selected_model"] = evaluate(y_test, probability, w_test)
        incumbent_test = evaluate(
            y_test, baseline.predict_proba(x.iloc[test])[:, 1], w_test, base_threshold
        )
        importance = permutation_importance(
            model, x.iloc[test], y_test, n_repeats=3, scoring="average_precision",
            sample_weight=w_test.to_numpy(), random_state=SEED,
        )

    bounds = {f: [float(x.iloc[fit][f].min()), float(x.iloc[fit][f].max())] for f in NUMERIC}
    categories = {f: sorted(x.iloc[fit][f].dropna().unique().tolist()) for f in CATEGORICAL}
    created = now()
    identifier = created.replace(":", "-").replace(".", "-")
    research = dict(
        threshold=threshold,
        prevalence=float(np.average(y_threshold, weights=w_threshold)),
        average_precision=evaluate(y_threshold, threshold_scores, w_threshold)["pr_auc"],
        selected_calibration=method,
        calibration_comparison=calibration_comparison,
        sweep=sweep,
        curves=explored,
        final_comparison=final_comparison,
        incumbent_test=incumbent_test,
        subgroups=subgroups(frame.iloc[test], y_test.to_numpy(), probability, w_test.to_numpy(), threshold),
    )
    complete = x.iloc[fit].dropna()
    reference = json.loads(complete.iloc[0].to_json()) if len(complete) else None
    report = dict(
        reference=reference,
        bootstrap_95_percent=confidence_intervals(y_test.to_numpy(), probability, w_test.to_numpy(), threshold),
        selection=dict(proposed=proposed, challenger=candidate, incumbent=control, incumbent_method=base_method),
        search=search,
        id=identifier, created_at=created, winner=winner, validation_comparison=comparison, test=evaluation,
        test_unweighted=evaluate(y_test, probability, threshold=threshold),
        features=FEATURES, bounds=bounds, categories=categories,
        importance=dict(zip(FEATURES, importance.importances_mean.tolist())),
        splits={key: len(value) for key, value in split.items()},
        source_provenance=sources,
        population_prevalence=float(np.average(y, weights=weight)),
        split_method="Six disjoint, condition-stratified splits of unique 2025 bridge IDs outside the original sample.",
        weighting="Inverse inclusion weights target the remaining eligible 2025 sampling frame; counts are raw.",
        training_config=dict(seed=SEED, candidate_trials=len(comparison), cpu_threads=JOBS,
                             experiment_seconds=perf_counter() - started),
        limitations=[
            "The estimate describes association with recorded FHWA Poor condition.",
            "The study uses one inventory vintage and a single cross-sectional evaluation.",
            "Inspection practices, environmental exposure and maintenance history can confound associations.",
            "Input-range guards are based on training support. Use independent engineering evidence for safety decisions.",
        ],
        research_summary={k: v for k, v in research.items() if k not in ("sweep", "curves", "subgroups")},
    )
    folder = DATA / "model"
    versions = folder / "versions"
    versions.mkdir(parents=True, exist_ok=True)
    version_artifact = versions / f"{identifier}.joblib"
    joblib.dump(dict(model=model, metadata=report), version_artifact)
    report["artifact_sha256"] = hashlib.sha256(version_artifact.read_bytes()).hexdigest()
    with NamedTemporaryFile(dir=folder, suffix=".joblib", delete=False) as handle:
        temp_artifact = Path(handle.name)
    try:
        joblib.dump(dict(model=model, metadata=report), temp_artifact)
        temp_artifact.replace(folder / "pipeline.joblib")
    finally:
        temp_artifact.unlink(missing_ok=True)
    write_json(folder / "feature_schema.json", dict(features=FEATURES, units="m", bounds=bounds, categories=categories))
    write_json(folder / "splits.json", {k: frame.id.iloc[v].tolist() for k, v in split.items()})
    write_json(folder / "research.json", dict(id=identifier, **research))
    write_json(folder / "metrics.json", report)
    np.savez(folder / "test_predictions.npz", y=y_test, probability=probability, weights=w_test, threshold=threshold)
    np.savez(folder / "threshold_predictions.npz", y=y_threshold, probability=threshold_scores, weights=w_threshold)
    with engine.begin() as c:
        c.execute(models.insert().values(
            id=identifier, created_at=created, metrics=json.dumps(report), artifact=str(version_artifact),
        ))
    if report_path:
        write_json(report_path, report)
    print("Incumbent", json.dumps(incumbent_test))
    print(json.dumps(dict(winner=winner, threshold=threshold, test=evaluation, splits=report["splits"]), indent=2))
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", type=Path, help="Write a compact machine-readable report without predictions.")
    parser.add_argument("--trials", type=int, default=0, help="Optuna budget per finalist, optional")
    parser.add_argument("--external", action="store_true", help="Also benchmark XGBoost, LightGBM and CatBoost")
    args = parser.parse_args()
    train(args.report, budget=args.trials, external=args.external)
