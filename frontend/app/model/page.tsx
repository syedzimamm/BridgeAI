"use client";

import { useState } from "react";
import { useData, type Metrics } from "@/lib/api";
import { Empty, ErrorBox, PageTitle } from "@/components/Common";
import {
  displayMetric,
  metricLabels,
  modelName,
  type Research,
} from "@/lib/model";
import ThresholdLab, { ConfusionMatrix } from "@/components/model/ThresholdLab";
import ModelComparison from "@/components/model/ModelComparison";
import PredictionForm from "@/components/model/PredictionForm";
import ModelEvidence from "@/components/model/ModelEvidence";

const sections = [
  "Summary",
  "Predict",
  "Threshold",
  "Comparisons",
  "Evidence",
] as const;

export default function Model() {
  const summary = useData<Metrics | { state: string }>("/model/metrics");
  const evaluation = useData<Research | { state: string }>("/model/evaluation");
  const [section, setSection] = useState<(typeof sections)[number]>("Summary");
  const data =
    summary.data && "test" in summary.data ? summary.data : undefined;
  const research =
    evaluation.data &&
    "sweep" in evaluation.data &&
    evaluation.data.id === data?.id
      ? evaluation.data
      : undefined;

  return (
    <>
      <PageTitle
        eyebrow="FHWA 2025 INVENTORY"
        title="Model evaluation"
        description="Explore measured performance and estimates of recorded Poor condition."
      />
      <ErrorBox error={summary.error || evaluation.error} />
      <nav className="model-sections" aria-label="Model sections">
        {sections.map((name) => (
          <button
            type="button"
            className="button secondary"
            aria-pressed={section === name}
            key={name}
            onClick={() => setSection(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {section === "Predict" ? (
        <PredictionForm metadata={data} />
      ) : !data ? (
        <Empty>
          {summary.error ||
            (summary.data
              ? "Model unavailable. Ingest the official archive and run training to populate this page."
              : "Loading model metadata.")}
        </Empty>
      ) : section === "Threshold" ? (
        research ? (
          <ThresholdLab key={research.id} data={research} />
        ) : (
          <Empty>
            {evaluation.data && "state" in evaluation.data
              ? evaluation.data.state
              : "Loading threshold data."}
          </Empty>
        )
      ) : section === "Comparisons" ? (
        <>
          <ModelComparison
            results={data.validation_comparison}
            winner={data.winner}
          />
          {research && (
            <ModelComparison
              results={research.final_comparison}
              winner="selected_model"
              fixed
            />
          )}
        </>
      ) : section === "Evidence" ? (
        <ModelEvidence metadata={data} research={research} />
      ) : (
        <>
          <section className="panel model-panel">
            <h2>Held-out performance</h2>
            <p>
              {modelName(data.winner)} · cutoff{" "}
              {(data.test.threshold ?? 0.5).toFixed(2)} ·{" "}
              {data.splits.test?.toLocaleString()} test records
            </p>
            <div className="model-metrics">
              {(
                [
                  "accuracy",
                  "balanced_accuracy",
                  "precision",
                  "recall",
                  "f1",
                  "pr_auc",
                  "roc_auc",
                  "brier",
                  "specificity",
                  "false_negative_rate",
                  "log_loss",
                  "mcc",
                ] as const
              )
                .filter(
                  (key) =>
                    data.test[key] !== undefined &&
                    (data.test[key] !== null || key === "precision"),
                )
                .map((key) => (
                  <div className="stat" key={key}>
                    <span>{metricLabels[key]}</span>
                    <strong>{displayMetric(key, data.test[key])}</strong>
                  </div>
                ))}
            </div>
            <p>{data.weighting}</p>
            {data.test.ece != null && (
              <p>
                Weighted calibration gap across ten probability bins:{" "}
                {(data.test.ece * 100).toFixed(2)} percentage points.
              </p>
            )}
            <ConfusionMatrix matrix={data.test.confusion_matrix} />
          </section>
          <section className="panel model-panel">
            <h2>Data and model provenance</h2>
            <p>
              Model version <code>{data.id}</code>
            </p>
            <p>{data.split_method}</p>
            <div className="chips">
              {Object.entries(data.splits).map(([key, size]) => (
                <span className="badge" key={key}>
                  {key.replaceAll("_", " ")} · {size.toLocaleString()}
                </span>
              ))}
            </div>
            {data.source_provenance.map((source) => (
              <div key={source.sha256}>
                <a href={source.url}>Official FHWA {source.vintage} archive</a>
                <p className="hash">SHA-256 {source.sha256}</p>
              </div>
            ))}
            <h3>Limitations</h3>
            <ul>
              {data.limitations.map((limitation) => (
                <li key={limitation}>{limitation}</li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
