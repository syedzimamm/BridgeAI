import { expect, test } from "vitest";
import { displayMetric, thresholdStep } from "./model";

test("slider indexes round to the two-decimal grid and respect endpoints", () => {
  expect(thresholdStep(-0.01)).toBe(0);
  expect(thresholdStep(0.184)).toBe(18);
  expect(thresholdStep(0.995)).toBe(100);
  expect(thresholdStep(1.1)).toBe(100);
});

test("undefined precision is distinct from measured zero", () => {
  expect(displayMetric("precision", null)).toBe("—");
  expect(displayMetric("recall", 0)).toBe("0.0%");
  expect(displayMetric("brier", 0.04586)).toBe("0.0459");
});
