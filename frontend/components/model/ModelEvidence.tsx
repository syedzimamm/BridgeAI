"use client";

import {
  Bar,
  BarChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Metrics } from "@/lib/api";
import { displayMetric, featureLabels, type Research } from "@/lib/model";

export default function ModelEvidence({
  metadata,
  research,
}: {
  metadata: Metrics;
  research?: Research;
}) {
  const features = Object.entries(metadata.importance)
    .map(([key, value]) => ({ name: featureLabels[key] ?? key, value }))
    .sort((a, b) => b.value - a.value);

  return (
    <>
      <div className="model-evaluation-grid">
        <section className="panel model-panel">
          <h2>Global feature importance</h2>
          <p>
            Average precision lost when each input is shuffled on the held-out
            partition. A high value means the classifier relied on that input.
            Correlated features can share credit, and importance measures
            association.
          </p>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={features} layout="vertical" margin={{ right: 15 }}>
              <XAxis type="number" />
              <YAxis dataKey="name" type="category" width={122} fontSize={11} />
              <Tooltip
                formatter={(value) => [
                  Number(value).toFixed(3),
                  "Average precision lost",
                ]}
              />
              <Bar dataKey="value" fill="#ae9aff" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </section>
        <section className="panel model-panel">
          <h2>Held-out calibration</h2>
          <p>
            Mean predicted score versus observed weighted Poor rate in each bin.
            Hover for the raw record count.
          </p>
          <div role="img" aria-label="Predicted versus observed Poor rate">
            <ResponsiveContainer width="100%" height={300}>
              <LineChart
                data={metadata.test.calibration}
                margin={{ right: 16, bottom: 24 }}
              >
                <XAxis
                  type="number"
                  dataKey="mean_probability"
                  domain={[0, 1]}
                  label={{ value: "Mean predicted score", position: "bottom" }}
                />
                <YAxis
                  type="number"
                  domain={[0, 1]}
                  label={{
                    value: "Observed rate",
                    angle: -90,
                    position: "insideLeft",
                  }}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload;
                    return (
                      <div className="chart-tooltip">
                        Predicted {row.mean_probability.toFixed(3)}
                        <br />
                        Observed {row.observed_fraction.toFixed(3)}
                        <br />
                        {row.count} records
                      </div>
                    );
                  }}
                />
                <ReferenceLine
                  segment={[
                    { x: 0, y: 0 },
                    { x: 1, y: 1 },
                  ]}
                  stroke="#8892aa"
                  strokeDasharray="5 5"
                />
                <Line
                  dataKey="observed_fraction"
                  stroke="#51c9b4"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
      {research && (
        <>
          <section className="panel model-panel">
            <h2>Calibration methods</h2>
            <p>
              Method selected by lowest weighted Brier score on an independent
              calibration-selection partition.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Brier score</th>
                  <th>Log loss</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(research.calibration_comparison).map(
                  ([name, result]) => (
                    <tr key={name}>
                      <th scope="row">
                        {name}{" "}
                        {name === research.selected_calibration && (
                          <span className="badge">Selected</span>
                        )}
                      </th>
                      <td>{displayMetric("brier", result.brier)}</td>
                      <td>{displayMetric("log_loss", result.log_loss)}</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </section>
          <section className="panel model-panel">
            <h2>Held-out subgroup results</h2>
            <p>
              Weighted rates use the fixed research cutoff. Rates are shown for
              groups with at least 100 records and 15 records per binary class.
              State slices share the overall test protocol. Geography itself was
              never used as a feature.
            </p>
            {Object.entries(research.subgroups).map(([group, rows]) => (
              <details key={group}>
                <summary>{group.replaceAll("_", " ")}</summary>
                <div className="model-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Group</th>
                        <th>Sample size</th>
                        <th>Poor records</th>
                        <th>Precision</th>
                        <th>Recall</th>
                        <th>F1</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(rows).map(([key, item]) => (
                        <tr key={key}>
                          <th scope="row">{key}</th>
                          <td>{item.n}</td>
                          <td>{item.positive}</td>
                          <td>
                            {displayMetric(
                              "precision",
                              item.metrics?.precision,
                            )}
                          </td>
                          <td>
                            {displayMetric("recall", item.metrics?.recall)}
                          </td>
                          <td>{displayMetric("f1", item.metrics?.f1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}
          </section>
        </>
      )}
    </>
  );
}
