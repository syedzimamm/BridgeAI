"""Candidate pipelines with the same raw eight-feature contract as inference."""

import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier

from ml.features import CATEGORICAL, NUMERIC

SEED = 42
JOBS = 2
DERIVED = ["average_span_m", "length_width_ratio", "span_length_ratio", "log_traffic", "traffic_per_m"]


def geometry(frame):
    result = frame.copy()
    length = result["length_m"].where(result["length_m"] > 0)
    width = result["width_m"].where(result["width_m"] > 0)
    spans = result["spans"].where(result["spans"] > 0)
    result["average_span_m"] = length / spans
    result["length_width_ratio"] = length / width
    result["span_length_ratio"] = result["max_span_m"] / length
    result["log_traffic"] = np.log1p(result["adt"].where(result["adt"] >= 0))
    result["traffic_per_m"] = result["adt"] / width
    return result


def exposure(frame):
    result = geometry(frame)
    result["age_log_traffic"] = result.age * result.log_traffic
    result["span_concentration"] = result.span_length_ratio * result.spans.where(result.spans > 0)
    return result


def pipeline(estimator, derived):
    numeric = NUMERIC + DERIVED if derived else NUMERIC
    if derived == "exposure":
        numeric += ["age_log_traffic", "span_concentration"]
    preprocess = ColumnTransformer(
        [
            ("numeric", Pipeline([("fill", SimpleImputer(strategy="median", add_indicator=True)),
                                  ("scale", StandardScaler())]), numeric),
            ("category", Pipeline([("fill", SimpleImputer(strategy="constant", fill_value="missing")),
                                   ("encode", OneHotEncoder(handle_unknown="ignore", sparse_output=False))]), CATEGORICAL),
        ]
    )
    transform = FunctionTransformer(geometry) if derived else "passthrough"
    if derived == "exposure":
        transform = FunctionTransformer(exposure)
    return Pipeline([("features", transform), ("preprocess", preprocess), ("classifier", estimator)])


def baseline_candidates():
    return {
        "majority": (DummyClassifier(strategy="most_frequent"), False),
        "class_prior": (DummyClassifier(strategy="prior"), False),
        "logistic_regression": (LogisticRegression(max_iter=500, random_state=SEED), True),
        "decision_tree": (DecisionTreeClassifier(max_depth=9, min_samples_leaf=30, random_state=SEED), True),
        "previous_random_forest": (
            RandomForestClassifier(n_estimators=160, min_samples_leaf=5, max_features=0.8,
                                   n_jobs=JOBS, random_state=SEED), False),
        "extra_trees": (
            ExtraTreesClassifier(n_estimators=160, min_samples_leaf=8, max_features=0.8,
                                 n_jobs=JOBS, random_state=SEED), True),
        "hist_gradient_boosting": (
            HistGradientBoostingClassifier(max_iter=160, max_leaf_nodes=15, l2_regularization=2,
                                           early_stopping=False, random_state=SEED), True),
    }


def tuning_candidates():
    return {
        "exposure_forest": (
            RandomForestClassifier(n_estimators=200, min_samples_leaf=8, max_features=0.65,
                                   n_jobs=JOBS, random_state=SEED), "exposure"),
        "forest_derived": (
            RandomForestClassifier(n_estimators=200, min_samples_leaf=8, max_features=0.65,
                                   n_jobs=JOBS, random_state=SEED), True),
        "boosting_31_leaves": (
            HistGradientBoostingClassifier(max_iter=250, learning_rate=0.07, max_leaf_nodes=31,
                                           l2_regularization=5, early_stopping=False, random_state=SEED), True),
        "boosting_63_leaves": (
            HistGradientBoostingClassifier(max_iter=300, learning_rate=0.06, max_leaf_nodes=63,
                                           l2_regularization=10, early_stopping=False, random_state=SEED), True),
    }
