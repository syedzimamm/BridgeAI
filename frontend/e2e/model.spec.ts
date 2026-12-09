import { expect, test } from "@playwright/test";
import type { Research } from "../lib/model";

test("architecture is available from navigation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Architecture" }).click();
  await expect(
    page.getByRole("heading", { name: "System architecture" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "BridgeAI components" }),
  ).toBeVisible();
});

test("real threshold data, curves, comparisons and prediction", async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    process.env.BRIDGE_REAL_DATA_TEST !== "1",
    "Provision the official archive and model",
  );
  const response = await request.get("/api/model/evaluation");
  expect(response.ok()).toBeTruthy();
  const data = (await response.json()) as Research;
  expect(data.sweep).toHaveLength(101);
  await page.goto("/model");
  await expect(
    page.getByRole("heading", { name: "Held-out performance" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Threshold", exact: true }).click();
  await page
    .getByRole("button", { name: "Research cutoff", exact: false })
    .click();
  const threshold = page.getByRole("slider", { name: "Prediction threshold" });
  await expect(threshold).toHaveValue(String(data.threshold));
  await expect(page.getByTestId("threshold-marker")).toHaveText(
    "Marked cutoff " + data.threshold.toFixed(2),
  );
  await expect(page.locator(".recharts-reference-dot-dot")).toHaveCount(1);
  const spin = page.getByRole("spinbutton", { name: "Enter cutoff" });
  await spin.fill("0");
  await spin.press("Enter");
  await expect(threshold).toHaveValue("0");
  const matrix = data.sweep[0].confusion_matrix;
  await expect(page.getByTestId("flagged-count")).toHaveText(
    String(matrix[0][1] + matrix[1][1]),
  );
  for (const [name, value] of [
    ["True negatives", matrix[0][0]],
    ["False positives", matrix[0][1]],
    ["False negatives", matrix[1][0]],
    ["True positives", matrix[1][1]],
  ] as const) {
    await expect(page.getByRole("cell", { name })).toHaveText(String(value));
  }
  await page.getByRole("button", { name: "Reset to 0.50" }).click();
  await expect(spin).toHaveValue("0.50");
  await page
    .getByRole("button", { name: "Research cutoff", exact: false })
    .click();
  await page.screenshot({
    path: testInfo.outputPath("threshold.png"),
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  const chart = page.getByRole("img", { name: "Recall versus Precision" });
  await expect(chart).toBeVisible();
  await expect
    .poll(() =>
      chart.evaluate((container) => {
        const svg = container.querySelector("svg.recharts-surface");
        return (
          !!svg && svg.getBoundingClientRect().width <= container.clientWidth
        );
      }),
    )
    .toBe(true);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.getByRole("button", { name: "Comparisons", exact: true }).click();
  const candidates = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Candidate comparison" }),
  });
  await candidates.getByLabel("Sort and chart by").selectOption("brier");
  await expect(
    candidates.getByRole("table").getByText("Majority baseline"),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Fixed held-out baseline comparison" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Predict", exact: true }).click();
  for (const [label, value] of [
    ["Age in 2025 (years)", "50"],
    ["Structure length (m)", "30"],
    ["Deck width (m)", "10"],
    ["Maximum span (m)", "15"],
    ["Average daily traffic", "100"],
    ["Main spans", "2"],
  ]) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }
  await page.getByLabel("FHWA material code").selectOption("3");
  await page.getByLabel("FHWA design code").selectOption("02");
  await page
    .getByRole("checkbox", { name: "I confirmed", exact: false })
    .check();
  await page.getByRole("button", { name: "Estimate association" }).click();
  await expect(
    page.getByRole("heading", { name: /Association estimate/ }),
  ).toBeVisible();
});
