from functools import lru_cache

import joblib
import pandas as pd
from backend.db import DATA
from ml.features import FEATURES, NUMERIC, CATEGORICAL


@lru_cache(maxsize=1)
def load_model(artifact, modified_ns):
    # The artifact is created by local training, never taken from an upload.
    return joblib.load(artifact)


def score(values, confirmed, context, *, explain_input=False):
    if not confirmed or any(values.get(f) is None for f in FEATURES):
        return dict(
            state="Insufficient information",
            reason="Confirm all eight inventory-compatible inputs, including units, before scoring.",
        )
    if context != "existing_2025":
        return dict(
            state="Unsupported input",
            reason="The model supports existing bridges with inventory-equivalent inputs as of 2025, not proposed designs.",
        )
    artifact = DATA / "model" / "pipeline.joblib"
    try:
        bundle = load_model(artifact, artifact.stat().st_mtime_ns)
    except FileNotFoundError:
        return dict(state="Model unavailable", reason="Ingest official data and train the local model first.")
    meta = bundle["metadata"]
    outside = [f for f in NUMERIC if not meta["bounds"][f][0] <= values[f] <= meta["bounds"][f][1]]
    outside += [f for f in CATEGORICAL if values[f] not in meta["categories"][f]]
    if outside:
        return dict(state="Unsupported input", reason="Outside training support: " + ", ".join(outside))
    frame = pd.DataFrame([values], columns=pd.Index(FEATURES, dtype=object))
    p = float(bundle["model"].predict_proba(frame)[0, 1])
    extra = {}
    if explain_input and meta.get("reference"):
        from ml.explain import explain
        extra["explanation"] = explain(bundle["model"], values, meta["reference"])
    return dict(
        **extra,
        state="Association estimate",
        probability=p,
        model_id=meta["id"],
        uncertainty="Unvalidated for this document; calibration is measured only on held-out 2025 inventory records.",
        reason="Estimated association with FHWA Poor condition. Not a collapse probability or structural-safety determination.",
    )
