"""Optional CPU challengers and fit-only search. No dependency on final labels."""
import numpy as np
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.metrics import average_precision_score
from sklearn.model_selection import GroupKFold

from ml.experiments import JOBS, SEED, pipeline


def external_candidates():
    from catboost import CatBoostClassifier
    from lightgbm import LGBMClassifier
    from xgboost import XGBClassifier

    return {
        "xgboost": (XGBClassifier(n_estimators=220, max_depth=5, learning_rate=.06, tree_method="hist",
                                  n_jobs=JOBS, random_state=SEED), True),
        "lightgbm": (LGBMClassifier(n_estimators=220, num_leaves=24, learning_rate=.06, verbosity=-1,
                                    n_jobs=JOBS, random_state=SEED), True),
        "catboost": (CatBoostClassifier(iterations=220, depth=6, learning_rate=.06, thread_count=JOBS,
                                        random_seed=SEED, verbose=False, allow_writing_files=False), True),
    }


def spatial_search(x, y, weight, states, budget):
    """Only training rows may enter this function. Rank families with state-blocked folds."""
    import optuna

    folds = list(GroupKFold(3).split(x, y, groups=states))
    if any(y.iloc[idx].nunique() != 2 for fold in folds for idx in fold):
        raise ValueError("Each geographic fold needs both classes")

    def estimator(family, params):
        if family == "hist":
            return HistGradientBoostingClassifier(max_iter=160, early_stopping=False, random_state=SEED, **params)
        cls = RandomForestClassifier if family == "rf" else ExtraTreesClassifier
        return cls(n_estimators=140, n_jobs=JOBS, random_state=SEED, **params)

    def measure(candidate):
        scores = []
        for fit, hold in folds:
            model = pipeline(candidate, True)
            model.fit(x.iloc[fit], y.iloc[fit], classifier__sample_weight=weight.iloc[fit].to_numpy())
            p = model.predict_proba(x.iloc[hold])[:, 1]
            scores.append(float(average_precision_score(y.iloc[hold], p, sample_weight=weight.iloc[hold])))
        return scores

    initial = {name: measure(estimator(name, {})) for name in ("rf", "extra", "hist")}
    finalists = sorted(initial, key=lambda key: np.mean(initial[key]), reverse=True)[:2]
    candidates, log = {}, {"initial_fold_ap": initial, "trials": {}}
    for family in finalists:
        def objective(trial):
            if family == "hist":
                trial.suggest_int("max_leaf_nodes", 8, 40)
                trial.suggest_float("l2_regularization", 0.1, 20, log=True)
                trial.suggest_float("learning_rate", .025, .15, log=True)
            else:
                trial.suggest_int("min_samples_leaf", 3, 32, log=True)
                trial.suggest_float("max_features", .35, 1.0)
            scores = measure(estimator(family, trial.params))
            trial.set_user_attr("fold_ap", scores)
            return float(np.mean(scores))

        study = optuna.create_study(direction="maximize", sampler=optuna.samplers.TPESampler(seed=SEED, n_startup_trials=3))
        study.optimize(objective, n_trials=budget, n_jobs=1)
        candidates["tuned_" + family] = (estimator(family, study.best_params), True)
        log["trials"][family] = [dict(params=t.params, scores=t.user_attrs["fold_ap"]) for t in study.trials]
    return candidates, log
