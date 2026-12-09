from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from backend import db, main
from ml.evaluate import evaluate
from ml.experiments import geometry
from ml.train import PARTITIONS, partition, threshold_sweep
from scripts import ingest_nbi


def test_weighted_operating_point_and_endpoints():
    y = np.array([0, 0, 1, 1])
    p = np.array([0.0, 0.5, 0.5, 0.75])
    w = np.array([9, 9, 1, 1])
    points = threshold_sweep(y, p, w)
    assert points[0]["confusion_matrix"] == [[0, 2], [0, 2]]
    assert points[50]["confusion_matrix"] == [[1, 1], [0, 2]]
    assert points[50]["precision"] == pytest.approx(2 / 11)
    assert points[50]["accuracy"] == pytest.approx(11 / 20)
    assert points[51]["recall"] == pytest.approx(0.5)
    assert points[100]["confusion_matrix"] == [[2, 0], [2, 0]]
    assert points[100]["precision"] is None
    report = evaluate(y, p, w, 0.5)
    assert report["accuracy"] == points[50]["accuracy"]
    assert sum(item["count"] for item in report["calibration"]) == 4


def test_partitions_are_reproducible_and_disjoint():
    labels = pd.Series([0, 0, 1, 1] * 100)
    split = partition(labels)
    again = partition(labels)
    assert tuple(split) == PARTITIONS
    assert sorted(np.concatenate(list(split.values())).tolist()) == list(range(len(labels)))
    assert [len(indices) for indices in split.values()] == [200, 40, 40, 40, 40, 40]
    for name, rows in split.items():
        assert np.array_equal(rows, again[name])
        assert labels.iloc[rows].mean() == 0.5


def test_geometry_uses_eight_input_contract_and_handles_missing_divisors():
    raw = pd.DataFrame({
        "length_m": [100.0, 0.0],
        "max_span_m": [30.0, 30.0],
        "width_m": [10.0, np.nan],
        "spans": [5.0, 0.0],
        "adt": [200.0, np.nan],
    })
    result = geometry(raw)
    assert result["average_span_m"].iloc[0] == 20
    assert result["span_length_ratio"].iloc[0] == pytest.approx(0.3)
    assert result["traffic_per_m"].iloc[0] == 20
    assert result["average_span_m"].isna().iloc[1]
    assert result["span_length_ratio"].isna().iloc[1]
    assert "average_span_m" not in raw


def test_legacy_exclusion_recreates_documented_sampling_order(monkeypatch):
    monkeypatch.setattr(ingest_nbi, "LEGACY_SIZES", {"Poor": 1, "Fair": 1, "Good": 1})
    groups = {label: [({"id": label + str(i)},) for i in (3, 2, 1)] for label in ("Good", "Poor", "Fair")}
    ingest_nbi.exclude_legacy_sample(groups)
    assert [[row[0]["id"] for row in groups[label]] for label in ("Poor", "Fair", "Good")] == [
        ["Poor1", "Poor2"], ["Fair2", "Fair3"], ["Good2", "Good3"],
    ]


def test_threshold_unavailable_and_prediction_validation(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DATA", Path(tmp_path))
    with TestClient(main.app) as client:
        response = client.get("/api/model/evaluation")
        assert response.status_code == 200
        assert "research ingestion" in response.json()["state"]
        invalid = client.post("/api/model/predict", json={"values": {"condition": "Poor"}})
        assert invalid.status_code == 422
        incomplete = client.post("/api/model/predict", json={"values": {"age": 50}})
        assert incomplete.json()["state"] == "Insufficient information"
