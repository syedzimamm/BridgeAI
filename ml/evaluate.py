"""Weighted evaluation of Poor-condition probabilities."""

import argparse
import json

import numpy as np
from sklearn.metrics import average_precision_score, brier_score_loss, confusion_matrix, log_loss, roc_auc_score


def operating_metrics(y, probability, weights, threshold):
    predicted = probability >= threshold
    raw = confusion_matrix(y, predicted, labels=[0, 1])
    tn, fp, fn, tp = confusion_matrix(y, predicted, labels=[0, 1], sample_weight=weights).ravel()
    recall = tp / (tp + fn)
    specificity = tn / (tn + fp)
    denominator = np.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn))
    return dict(
        accuracy=float((tp + tn) / (tp + tn + fp + fn)),
        balanced_accuracy=float((recall + specificity) / 2),
        precision=float(tp / (tp + fp)) if tp + fp else None,
        recall=float(recall),
        specificity=float(specificity),
        f1=float(2 * tp / (2 * tp + fp + fn)),
        false_positive_rate=float(1 - specificity),
        false_negative_rate=float(1 - recall),
        mcc=float((tp * tn - fp * fn) / denominator) if denominator else 0.0,
        confusion_matrix=raw.tolist(),
    )


def evaluate(y, probability, weights=None, threshold=0.5):
    p = np.asarray(probability)
    y = np.asarray(y)
    w = np.ones(len(y)) if weights is None else np.asarray(weights)
    bins = np.minimum((10 * p).astype(int), 9)
    calibration = []
    for i in range(10):
        mask = bins == i
        if mask.any():
            calibration.append(
                dict(
                    mean_probability=float(np.average(p[mask], weights=w[mask])),
                    observed_fraction=float(np.average(y[mask], weights=w[mask])),
                    count=int(mask.sum()),
                )
            )
    ece = sum(w[bins == i].sum() * abs(np.average(p[bins == i] - y[bins == i], weights=w[bins == i]))
              for i in np.unique(bins)) / w.sum()
    return dict(
        ece=float(ece),
        **operating_metrics(y, p, w, threshold),
        threshold=threshold,
        pr_auc=float(average_precision_score(y, p, sample_weight=w)),
        roc_auc=float(roc_auc_score(y, p, sample_weight=w)),
        brier=float(brier_score_loss(y, p, sample_weight=w)),
        log_loss=float(log_loss(y, p, sample_weight=w, labels=[0, 1])),
        calibration=calibration,
        confusion_matrix_note="Unweighted sample counts; rows actual, columns predicted [non-Poor, Poor].",
    )


def confidence_intervals(y, probability, weights, threshold, replicates=300, seed=42):
    """Resample within each sampling-weight/class stratum at the fixed cutoff."""
    rng = np.random.default_rng(seed)
    strata = [np.flatnonzero((y == label) & (weights == w))
              for label, w in sorted(set(zip(y.tolist(), weights.tolist())))]
    estimates = {"accuracy": [], "recall": [], "f1": [], "pr_auc": []}
    for _ in range(replicates):
        index = np.concatenate([rng.choice(group, size=len(group)) for group in strata])
        metrics = operating_metrics(y[index], probability[index], weights[index], threshold)
        metrics["pr_auc"] = average_precision_score(y[index], probability[index], sample_weight=weights[index])
        for metric, values in estimates.items():
            values.append(metrics[metric])
    return {name: np.quantile(values, [0.025, 0.975]).tolist() for name, values in estimates.items()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--predictions", default="data/model/test_predictions.npz")
    parser.add_argument("--bootstrap", action="store_true", help="Report fixed-threshold 95% bootstrap intervals.")
    args = parser.parse_args()
    with np.load(args.predictions) as data:
        threshold = float(data["threshold"]) if "threshold" in data else 0.5
        result = evaluate(data["y"], data["probability"], data["weights"], threshold)
        if args.bootstrap:
            result["bootstrap_95_percent"] = confidence_intervals(
                data["y"], data["probability"], data["weights"], threshold
            )
        print(json.dumps(result, indent=2))
