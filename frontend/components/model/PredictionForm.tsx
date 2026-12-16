"use client";

import { useState, type FormEvent } from "react";
import { api, type Score, type Metrics } from "@/lib/api";
import { featureLabels } from "@/lib/model";
import { ErrorBox } from "@/components/Common";

export default function PredictionForm({ metadata }: { metadata?: Metrics }) {
  const [score, setScore] = useState<Score>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entries = new FormData(event.currentTarget);
    const values = Object.fromEntries(
      Object.keys(featureLabels).map((key) => [key, entries.get(key)]),
    );
    setScore(undefined);
    setError("");
    setBusy(true);
    try {
      setScore(
        await api<Score>("/model/predict", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            values,
            units: "m",
            confirmed: entries.get("confirmed") === "on",
            context: "existing_2025",
          }),
        }),
      );
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Prediction request failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel model-panel">
      <h2>Inventory prediction</h2>
      <p>
        Enter eight measured inputs for an existing bridge as of 2025. This form
        returns an association score and does not store the submission.
      </p>
      <form onSubmit={submit} onChange={() => setScore(undefined)}>
        <div className="model-metrics">
          {Object.entries(featureLabels).map(([key, label]) => {
            const codes = metadata?.categories?.[key];
            const bounds = metadata?.bounds?.[key];
            return (
              <label key={key}>
                {label}
                {codes ? (
                  <select required defaultValue="" name={key}>
                    <option value="" disabled>
                      Select code
                    </option>
                    {codes.map((code) => (
                      <option key={code}>{code}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    name={key}
                    type={
                      key === "material" || key === "design" ? "text" : "number"
                    }
                    min={bounds?.[0] ?? 0}
                    max={bounds?.[1]}
                    step="any"
                  />
                )}
              </label>
            );
          })}
        </div>
        <div className="model-controls">
          <label>
            <input type="checkbox" name="confirmed" required /> I confirmed the
            inputs and metre units.
          </label>
          <button type="submit" disabled={busy} className="button">
            {busy ? "Scoring…" : "Estimate association"}
          </button>
        </div>
      </form>
      <ErrorBox error={error} />
      {score && (
        <div role="status">
          <h3>
            {score.state}
            {score.probability == null
              ? ""
              : " · " + (score.probability * 100).toFixed(1) + "%"}
          </h3>
          <p>{score.reason}</p>
          {score.model_id && <p>Model version {score.model_id}</p>}
          {score.explanation && <Effects data={score.explanation} />}
          {score.uncertainty && <p>{score.uncertainty}</p>}
        </div>
      )}
    </section>
  );
}

function Effects({ data }: { data: NonNullable<Score["explanation"]> }) {
  const rows = Object.entries(data.contributions).sort(
    (a, b) => Math.abs(b[1]) - Math.abs(a[1]),
  );
  const max = Math.max(0.001, ...rows.map(([, value]) => Math.abs(value)));
  return (
    <section className="effects">
      <h3>What changed the estimate?</h3>
      <p>
        Starting estimate for one complete training record:{" "}
        {(100 * data.reference_probability).toFixed(2)}%. Each bar shows a
        Shapley contribution in percentage points relative to that record.
        Mixed inputs can be unrealistic. These differences are not causal.
      </p>
      {rows.map(([key, value]) => (
        <div className="effect-row" key={key}>
          <span>
            {featureLabels[key]}
            <small>Reference: {data.reference[key]}</small>
          </span>
          <div className="effect-track" aria-hidden="true">
            <i
              className={value < 0 ? "negative" : "positive"}
              style={{ width: (50 * Math.abs(value)) / max + "%" }}
            />
          </div>
          <strong>
            {value > 0 ? "+" : ""}
            {(100 * value).toFixed(2)} pp
          </strong>
        </div>
      ))}
    </section>
  );
}
