"use client";

import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  displayMetric,
  metricLabels,
  modelName,
  thresholdStep,
  type Research,
} from "@/lib/model";

export function ConfusionMatrix({ matrix }: { matrix: number[][] }) {
  return (
    <table>
      <caption>Confusion matrix · raw record counts</caption>
      <thead>
        <tr>
          <th scope="col">Actual / predicted</th>
          <th scope="col">Non-Poor</th>
          <th scope="col">Poor</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Non-Poor</th>
          <td aria-label="True negatives">{matrix[0][0]}</td>
          <td aria-label="False positives">{matrix[0][1]}</td>
        </tr>
        <tr>
          <th scope="row">Poor</th>
          <td aria-label="False negatives">{matrix[1][0]}</td>
          <td aria-label="True positives">{matrix[1][1]}</td>
        </tr>
      </tbody>
    </table>
  );
}

const colors = ["#ae9aff", "#51c9b4"];
const axes = {
  pr: ["recall", "precision", "Recall", "Precision"],
  roc: ["fpr", "recall", "False-positive rate", "Recall"],
  threshold: ["threshold", "f1", "Threshold", "Score"],
} as const;

export default function ThresholdLab({ data }: { data: Research }) {
  const [step, setStep] = useState(50);
  const [number, setNumber] = useState("0.50");
  const [view, setView] = useState<keyof typeof axes>("pr");
  const [compare, setCompare] = useState(false);
  const point = data.sweep[step];
  const [x, y, xLabel, yLabel] = axes[view];

  function setThreshold(value: number) {
    const next = thresholdStep(value);
    setStep(next);
    setNumber((next / 100).toFixed(2));
  }

  const displayedCurves = compare
    ? ["selected_model", "previous_random_forest"]
    : ["selected_model"];

  return (
    <section className="panel model-panel">
      <h2>Threshold simulator</h2>
      <p>
        Use the dedicated threshold-selection partition to explore tradeoffs. A
        bridge is classified as Poor when its score meets or exceeds the cutoff.
        Lower cutoffs generally catch more Poor records and flag more non-Poor
        records.
      </p>
      <div className="model-controls">
        <label>
          Prediction threshold <output>{point.threshold.toFixed(2)}</output>
          <input
            aria-label="Prediction threshold"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={point.threshold}
            onChange={(event) => setThreshold(event.target.valueAsNumber)}
          />
        </label>
        <label>
          Enter cutoff
          <input
            type="number"
            min={0}
            max={1}
            step={0.01}
            value={number}
            onChange={(event) => {
              setNumber(event.target.value);
              if (Number.isFinite(event.target.valueAsNumber))
                setStep(thresholdStep(event.target.valueAsNumber));
            }}
            onBlur={() => setNumber((step / 100).toFixed(2))}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
        </label>
        <button
          type="button"
          className="button secondary"
          onClick={() => setThreshold(0.5)}
        >
          Reset to 0.50
        </button>
        <button
          type="button"
          className="button secondary"
          title="Cutoff with highest weighted F1 on dedicated threshold-selection data"
          onClick={() => setThreshold(data.threshold)}
        >
          Research cutoff {data.threshold.toFixed(2)}
        </button>
      </div>
      <div className="model-metrics" aria-live="polite">
        {(
          [
            "accuracy",
            "balanced_accuracy",
            "precision",
            "recall",
            "f1",
            "specificity",
            "false_positive_rate",
            "false_negative_rate",
          ] as const
        ).map((metric) => (
          <div className="stat" key={metric}>
            <span>{metricLabels[metric]}</span>
            <strong>{displayMetric(metric, point[metric])}</strong>
          </div>
        ))}
      </div>
      <div className="model-evaluation-grid">
        <div className="model-table">
          <p>
            Weighted metrics above.{" "}
            <strong data-testid="flagged-count">
              {point.confusion_matrix[0][1] + point.confusion_matrix[1][1]}
            </strong>{" "}
            records classified as Poor in this sample.
          </p>
          <ConfusionMatrix matrix={point.confusion_matrix} />
        </div>
        <div className="threshold-chart">
          <div className="model-controls">
            <label>
              Curve
              <select
                value={view}
                onChange={(event) =>
                  setView(event.target.value as keyof typeof axes)
                }
              >
                <option value="pr">Precision–recall</option>
                <option value="roc">ROC</option>
                <option value="threshold">Scores by cutoff</option>
              </select>
            </label>
            {view !== "threshold" && (
              <label>
                <input
                  type="checkbox"
                  checked={compare}
                  onChange={(event) => setCompare(event.target.checked)}
                />{" "}
                Compare Random Forest
              </label>
            )}
          </div>
          {view === "pr" && (
            <p>
              Average precision {(data.average_precision * 100).toFixed(1)}% ·
              weighted prevalence {(data.prevalence * 100).toFixed(1)}%
            </p>
          )}
          <div role="img" aria-label={xLabel + " versus " + yLabel}>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart
                data={view === "threshold" ? data.sweep : undefined}
                margin={{ bottom: 24, right: 16, top: 12 }}
              >
                <CartesianGrid stroke="#282c3b" />
                <XAxis
                  type="number"
                  domain={[0, 1]}
                  allowDataOverflow
                  dataKey={x}
                  label={{ value: xLabel, position: "bottom" }}
                  stroke="#aeb8cf"
                />
                <YAxis
                  type="number"
                  domain={[0, 1]}
                  allowDataOverflow
                  label={{ value: yLabel, angle: -90, position: "insideLeft" }}
                  stroke="#aeb8cf"
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload;
                    return (
                      <div className="chart-tooltip">
                        {Object.keys(row)
                          .filter((key) =>
                            [
                              "precision",
                              "recall",
                              "f1",
                              "threshold",
                              "fpr",
                            ].includes(key),
                          )
                          .map((key) => (
                            <div key={key}>
                              {key.toUpperCase().replace("_", " ")}{" "}
                              {row[key] == null
                                ? "—"
                                : Number(row[key]).toFixed(3)}
                            </div>
                          ))}
                      </div>
                    );
                  }}
                />
                {view === "pr" && (
                  <ReferenceLine
                    y={data.prevalence}
                    stroke="#8892aa"
                    strokeDasharray="5 5"
                  />
                )}
                {view === "threshold"
                  ? (["f1", "precision", "recall"] as const).map(
                      (metric, i) => (
                        <Line
                          key={metric}
                          name={metricLabels[metric]}
                          dataKey={metric}
                          stroke={[...colors, "#f0bf70"][i]}
                          dot={false}
                          isAnimationActive={false}
                        />
                      ),
                    )
                  : displayedCurves.map((name, i) => (
                      <Line
                        key={name}
                        name={modelName(name)}
                        data={data.curves[name][view]}
                        dataKey={y}
                        stroke={colors[i]}
                        dot={false}
                        isAnimationActive={false}
                      />
                    ))}
                {view === "pr" && point.precision != null && (
                  <ReferenceDot
                    x={point.recall}
                    y={point.precision}
                    r={6}
                    fill="#fff"
                    stroke="#8f73ff"
                    label={point.threshold.toFixed(2)}
                  />
                )}
                {view === "roc" && (
                  <ReferenceDot
                    x={point.false_positive_rate}
                    y={point.recall}
                    r={6}
                    fill="#fff"
                    stroke="#8f73ff"
                    label={point.threshold.toFixed(2)}
                  />
                )}
                {view === "threshold" && (
                  <ReferenceLine
                    x={point.threshold}
                    stroke="#fff"
                    strokeDasharray="5 5"
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {view === "threshold" && (
            <p>F1 (purple) · precision (teal) · recall (amber)</p>
          )}
          {compare && view !== "threshold" && (
            <p>
              Selected pipeline (purple) · previous Random Forest configuration
              (teal)
            </p>
          )}
          {view === "pr" && (
            <p data-testid="threshold-marker">
              {point.precision == null
                ? "No predicted positives at this cutoff; precision is undefined."
                : "Marked cutoff " + point.threshold.toFixed(2)}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
