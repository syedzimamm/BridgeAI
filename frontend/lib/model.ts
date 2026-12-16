import type { Evaluation } from "./api";

export const metricLabels = {
  accuracy: "Accuracy",
  balanced_accuracy: "Balanced accuracy",
  precision: "Precision",
  recall: "Recall",
  f1: "F1",
  specificity: "Specificity",
  false_positive_rate: "False-positive rate",
  false_negative_rate: "False-negative rate",
  pr_auc: "Average precision",
  roc_auc: "ROC AUC",
  brier: "Brier score",
  log_loss: "Log loss",
  mcc: "Matthews correlation",
  training_seconds: "Training (s)",
  inference_ms_per_1000: "Inference (ms / 1,000)",
} as const;

export type Metric = keyof typeof metricLabels;
export type ThresholdPoint = {
  threshold: number;
  accuracy: number;
  balanced_accuracy: number;
  precision: number | null;
  recall: number;
  f1: number;
  specificity: number;
  false_positive_rate: number;
  false_negative_rate: number;
  confusion_matrix: number[][];
};
export type CurveSet = {
  pr: {
    recall: number;
    precision: number;
    threshold: number | null;
    f1: number | null;
  }[];
  roc: { fpr: number; recall: number }[];
};

export type Research = {
  id: string;
  threshold: number;
  prevalence: number;
  average_precision: number;
  selected_calibration: string;
  sweep: ThresholdPoint[];
  curves: Record<string, CurveSet>;
  final_comparison: Record<string, Evaluation>;
  calibration_comparison: Record<string, Evaluation>;
  subgroups: Record<
    string,
    Record<
      string,
      {
        n: number;
        positive: number;
        metrics: ThresholdPoint | null;
      }
    >
  >;
};

export const featureLabels: Record<string, string> = {
  age: "Age in 2025 (years)",
  length_m: "Structure length (m)",
  width_m: "Deck width (m)",
  max_span_m: "Maximum span (m)",
  adt: "Average daily traffic",
  spans: "Main spans",
  material: "FHWA material code",
  design: "FHWA design code",
};

export const models: Record<string, [string, string]> = {
  majority: [
    "Majority baseline",
    "Assigns every bridge to the most common weighted class. It sets an accuracy floor and detects zero Poor records.",
  ],
  class_prior: [
    "Class-prior baseline",
    "Assigns the weighted Poor prevalence as every probability. It tests probability quality with no learning from inputs.",
  ],
  logistic_regression: [
    "Logistic regression",
    "Fits linear log-odds to scaled features. It is fast and interpretable, with limited nonlinear interactions.",
  ],
  decision_tree: [
    "Decision tree",
    "Uses a single tree of split rules. The rules are readable, but a single tree can be sensitive to training examples.",
  ],
  previous_random_forest: [
    "Previous Random Forest configuration",
    "Averages bootstrapped trees on the eight original fields. This run refits the original estimator settings on the fresh training partition.",
  ],
  random_forest: [
    "Random Forest (archived)",
    "Averages bootstrap-trained decision trees to reduce variance.",
  ],
  extra_trees: [
    "Extra Trees",
    "Averages trees with randomized split thresholds, trading additional randomness for variance reduction.",
  ],
  gradient_boosting: [
    "Histogram gradient boosting",
    "Builds trees sequentially to improve the current score, using value bins to reduce cost.",
  ],
  hist_gradient_boosting: [
    "Histogram gradient boosting",
    "Builds trees sequentially to improve the current score, using value bins to reduce cost.",
  ],
  exposure_forest: [
    "Forest · exposure interactions",
    "Tests age times log traffic and maximum span relative to average span against the same forest without those terms.",
  ],
  forest_derived: [
    "Random Forest with ratios",
    "Adds geometric and traffic transformations to the forest's input and changes leaf size and feature subsampling.",
  ],
  boosting_31_leaves: [
    "Gradient boosting · 31 leaves",
    "Allows richer tree interactions with regularization and a slower learning rate.",
  ],
  boosting_63_leaves: [
    "Gradient boosting · 63 leaves",
    "Allows deeper interactions through a larger leaf budget. Greater flexibility increases overfitting risk.",
  ],
  selected_model: [
    "Selected model",
    "Selected using validation average precision, with calibration chosen independently by Brier score.",
  ],
};

export function modelName(name: string) {
  return models[name]?.[0] ?? name.replaceAll("_", " ");
}

export function displayMetric(
  metric: Metric,
  value: number | null | undefined,
) {
  if (value == null) return "—";
  if (["brier", "log_loss", "mcc"].includes(metric)) return value.toFixed(4);
  if (metric === "training_seconds" || metric === "inference_ms_per_1000")
    return value.toFixed(2);
  return (value * 100).toFixed(1) + "%";
}

export function thresholdStep(value: number) {
  return Math.round(Math.max(0, Math.min(1, value)) * 100);
}
