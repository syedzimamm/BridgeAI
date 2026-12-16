"""Synthetic software checks. Never used for reported performance."""
import json

import joblib
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sklearn.linear_model import LogisticRegression

from backend import db, inference, main
from ml.evaluate import evaluate
from ml.experiments import pipeline
from ml.features import CATEGORICAL, FEATURES, NUMERIC
from scripts.audit_baseline import verify


def test_baseline_recomputation(tmp_path):
    y, p, w = np.array([1, 0, 1, 0]), np.array([.8, .3, .6, .1]), np.array([1., 3., 1., 2.])
    metrics = evaluate(y, p, w)
    assert metrics["ece"] == pytest.approx(1.7 / 7)
    np.savez(tmp_path / "test_predictions.npz", y=y, probability=p, weights=w)
    (tmp_path / "metrics.json").write_text(json.dumps(dict(id="test", features=FEATURES, test=metrics)))
    (tmp_path / "splits.json").write_text(json.dumps(dict(train=[5], test=[1, 2, 3, 4])))
    assert verify(tmp_path)["unique_ids"] == 5
    (tmp_path / "splits.json").write_text(json.dumps(dict(train=[1], test=[1, 2, 3, 4])))
    with pytest.raises(ValueError, match="Overlapping"):
        verify(tmp_path)


@pytest.mark.parametrize("legacy", [True, False])
def test_prediction_artifact_and_explanation(tmp_path, monkeypatch, legacy):
    monkeypatch.setattr(db, "DATA", tmp_path)
    monkeypatch.setattr(inference, "DATA", tmp_path)
    folder = tmp_path / "model"
    folder.mkdir()
    rows = [dict(age=i, length_m=45, width_m=10, max_span_m=15, adt=150, spans=3,
                 material="3", design="02") for i in range(1, 25)]
    frame = pd.DataFrame(rows, columns=pd.Index(FEATURES, dtype=object))
    model = pipeline(LogisticRegression(), True).fit(frame, np.arange(len(rows)) >= 12)
    meta = dict(id="fixture", bounds={k: [0, 200] for k in NUMERIC},
                categories={k: [rows[0][k]] for k in CATEGORICAL})
    if not legacy:
        meta["reference"] = rows[0]
    joblib.dump(dict(model=model, metadata=meta), folder / "pipeline.joblib")
    with TestClient(main.app) as client:
        response = client.post("/api/model/predict", json=dict(values=rows[-1], confirmed=True,
                                                               context="existing_2025", units="m"))
        assert response.status_code == 200
        result = response.json()
        assert result["model_id"] == "fixture"
        if legacy:
            assert "explanation" not in result
        else:
            e = result["explanation"]
            assert set(e["contributions"]) == set(FEATURES)
            assert e["reference_probability"] + sum(e["contributions"].values()) == pytest.approx(result["probability"])
            assert e["contributions"]["age"] > 0


def test_training_roundtrip_offline(tmp_path, monkeypatch):
    from ml import train

    monkeypatch.setattr(db, "DATA", tmp_path)
    monkeypatch.setattr(train, "DATA", tmp_path)
    engine = db.connect(f"sqlite:///{tmp_path / 'fixture.db'}")
    monkeypatch.setattr(train, "connect", lambda: engine)
    rng = np.random.default_rng(123)
    rows, samples = [], []
    for i in range(20000):
        age = int(rng.integers(5, 95))
        label = "Poor" if rng.random() < age / 160 else "Good"
        rows.append(dict(id=str(i), source_id="fixture", state=str(i % 10), structure_number=str(i),
                         age=age, adt=i % 1000, material="3", design="02", length_m=45,
                         width_m=10, max_span_m=15, spans=3, condition=label))
        samples.append(dict(bridge_id=str(i), label=label, seed=123,
                            inclusion_probability=.3 if label == "Poor" else .05))
    with engine.begin() as conn:
        conn.execute(db.provenance.insert(), dict(id="fixture", vintage=2025, imported_at=db.now(),
                     url="fixture", sha256="fixture", details=json.dumps(dict(
                         legacy_sample_excluded=True, study_57_excluded=True))))
        conn.execute(db.bridges.insert(), rows)
        conn.execute(db.samples.insert(), samples)
    report = train.train()
    assert verify(tmp_path / "model")["model_id"] == report["id"]
    assert "exposure_forest" in report["validation_comparison"]
    if report["winner"] != "previous_random_forest":
        selection = report["selection"]
        assert selection["challenger"]["pr_auc"] > selection["incumbent"]["pr_auc"]
        assert selection["challenger"]["brier"] <= selection["incumbent"]["brier"]
    with pytest.raises(ValueError, match="Refusing"):
        train.train()
    engine.dispose()


def test_state_search():
    pytest.importorskip("optuna")
    from ml.challenge import spatial_search

    x = pd.DataFrame([dict(age=i, length_m=40, width_m=10, max_span_m=20, spans=2, adt=500,
                           material="3", design="02") for i in range(90)])
    x.columns = pd.Index(x.columns, dtype=object)
    winners, log = spatial_search(x, pd.Series([0, 1] * 45), pd.Series([1.] * 90),
                                  pd.Series(np.repeat(np.arange(9), 10)), 1)
    assert len(winners) == 2
    assert len(log["initial_fold_ap"]) == 3
    assert all(len(rows[0]["scores"]) == 3 for rows in log["trials"].values())
