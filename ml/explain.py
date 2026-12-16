"""Exact Shapley attribution against one training reference in raw input space."""
from math import comb

import numpy as np
import pandas as pd

from ml.features import FEATURES


def explain(model, values, reference):
    n = len(FEATURES)
    rows = [[values[name] if mask & (1 << j) else reference[name] for j, name in enumerate(FEATURES)]
            for mask in range(1 << n)]
    frame = pd.DataFrame(rows, columns=pd.Index(FEATURES, dtype=object))
    p = np.asarray(model.predict_proba(frame))[:, 1]
    effects = {}
    for j, name in enumerate(FEATURES):
        bit = 1 << j
        effects[name] = float(sum((p[m | bit] - p[m]) / (n * comb(n - 1, m.bit_count()))
                                  for m in range(1 << n) if not m & bit))
    if not np.isfinite(p).all() or not np.isclose(p[0] + sum(effects.values()), p[-1], atol=1e-8):
        raise ValueError("Invalid probability decomposition")
    return {"reference_probability": float(p[0]), "contributions": effects, "reference": reference}
