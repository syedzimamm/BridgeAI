"""Read-only check of the exact local baseline. Never retrains or writes to DATA."""
import json
import math

import numpy as np

from backend.db import DATA
from ml.evaluate import evaluate
from ml.features import FEATURES


def verify(folder):
    meta = json.loads((folder / "metrics.json").read_text())
    splits = json.loads((folder / "splits.json").read_text())
    ids = [key for group in splits.values() for key in group]
    if len(ids) != len(set(ids)) or meta["features"] != FEATURES:
        raise ValueError("Overlapping bridge IDs or incompatible model inputs")
    with np.load(folder / "test_predictions.npz", allow_pickle=False) as saved:
        if len(saved["y"]) != len(splits["test"]):
            raise ValueError("Test split length does not match predictions")
        result = evaluate(saved["y"], saved["probability"], saved["weights"],
                          float(saved["threshold"]) if "threshold" in saved else 0.5)
    for field in ("pr_auc", "brier", "precision", "recall", "f1"):
        a, b = result[field], meta["test"][field]
        if a != b and (a is None or b is None or not math.isclose(a, b, abs_tol=1e-8)):
            raise ValueError(f"Metric mismatch: {field}")
    return {"model_id": meta["id"], "unique_ids": len(ids), "verified": result}


if __name__ == "__main__":
    print(json.dumps(verify(DATA / "model"), indent=2))
