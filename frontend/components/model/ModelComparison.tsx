"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Evaluation } from "@/lib/api";
import {
  displayMetric,
  metricLabels,
  modelName,
  models,
  type Metric,
} from "@/lib/model";

const columns = [
  "accuracy",
  "balanced_accuracy",
  "precision",
  "recall",
  "f1",
  "pr_auc",
  "roc_auc",
  "brier",
  "training_seconds",
  "inference_ms_per_1000",
] as const;

export default function ModelComparison({
  results,
  winner,
  fixed = false,
}: {
  results: Record<string, Evaluation>;
  winner: string;
  fixed?: boolean;
}) {
  const [metric, setMetric] = useState<Metric>("pr_auc");
  const keys = fixed ? columns.slice(0, 8) : columns;
  const lowerIsBetter = [
    "brier",
    "training_seconds",
    "inference_ms_per_1000",
  ].includes(metric);
  const rows = Object.entries(results).sort(([, a], [, b]) => {
    const first = a[metric];
    const second = b[metric];
    if (first == null) return second == null ? 0 : 1;
    if (second == null) return -1;
    return lowerIsBetter ? first - second : second - first;
  });
  const chartData = rows.flatMap(([name, item]) => {
    const value = item[metric];
    return value == null ? [] : [{ name: modelName(name), value }];
  });
  const change =
    results[winner] && results.previous_random_forest
      ? 100 * (results[winner].pr_auc - results.previous_random_forest.pr_auc)
      : null;

  return (
    <section className="panel model-panel">
      <h2>
        {fixed ? "Fixed held-out baseline comparison" : "Candidate comparison"}
      </h2>
      <p>
        {fixed
          ? "All models use the untouched test partition at the same 0.50 cutoff. The separate held-out summary uses the research cutoff chosen earlier."
          : "All candidates use the same weighted model-selection partition. The winner has the highest average precision. Threshold-dependent columns use 0.50."}
      </p>
      {change != null && winner !== "previous_random_forest" && (
        <p>
          Selected versus previous Random Forest configuration ·{" "}
          {change >= 0 ? "+" : ""}
          {change.toFixed(2)} percentage points in average precision.
        </p>
      )}
      <label className="model-sort">
        Sort and chart by
        <select
          value={metric}
          onChange={(event) => setMetric(event.target.value as Metric)}
        >
          {keys.map((key) => (
            <option key={key} value={key}>
              {metricLabels[key]}
            </option>
          ))}
        </select>
      </label>
      <div className="model-table">
        <table>
          <thead>
            <tr>
              <th scope="col">Model</th>
              {keys.map((key) => (
                <th scope="col" key={key}>
                  {metricLabels[key]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, item]) => (
              <tr key={name}>
                <th scope="row">
                  {modelName(name)}{" "}
                  {name === winner && <span className="badge">Selected</span>}
                </th>
                {keys.map((key) => (
                  <td key={key}>{displayMetric(key, item[key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {chartData.length > 0 && (
        <ResponsiveContainer
          width="100%"
          height={Math.max(210, rows.length * 36)}
        >
          <BarChart data={chartData} layout="vertical" margin={{ right: 20 }}>
            <XAxis type="number" />
            <YAxis type="category" dataKey="name" width={175} fontSize={10} />
            <Tooltip
              formatter={(value) => [
                displayMetric(metric, Number(value)),
                metricLabels[metric],
              ]}
            />
            <Bar dataKey="value" fill="#ae9aff" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      )}
      {!fixed && (
        <details>
          <summary>How the candidates work</summary>
          <dl>
            {rows.map(([name]) => (
              <div key={name}>
                <dt>{modelName(name)}</dt>
                <dd>{models[name]?.[1]}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </section>
  );
}
