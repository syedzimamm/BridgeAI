# Upgrade verification

## Reproducible data and research run

- SHA-256 matched the official archive used in the original experiment.
- Parsed 624,193 source records and imported the 50,000-record seed-57 sample. Compared the saved original 20,000 IDs with the new split IDs and found zero overlap. The fresh test contains 5,000 unique bridges.
- Fitted ten candidates and checked the calibration and cutoff choices on disjoint partitions before evaluating test predictions.
- Recomputed the fixed test and confidence intervals from saved predictions. Also recomputed archived metrics from the older saved prediction array. The earlier and current studies use different cohorts and class weights.
- Measured about 86 seconds for the fresh experiment with two worker threads on the verification machine. The threshold simulator performs no network call per slider change. Network throughput, container size and concurrent load were outside this verification.

## Checks

| Check | Result |
|---|---|
| Python, including real ingest and artifact assertions | 32 tests passed |
| Ruff | Passed |
| Frontend formatting, TypeScript and Vitest | Passed. The Windows formatting check used automatic end-of-line detection. Three Vitest tests passed. |
| Next.js production build | Passed, with nine static pages generated |
| Chrome with built Next.js files and real in-process FastAPI | Verified threshold input, confusion matrix, chart marker, small-screen width, model comparison, prediction, architecture rendering, paginated inventory, PDF upload, finding overlays, edits and annotated PDF download. Captured screenshots from the verified build. |
| Standard Playwright using local HTTP servers | Local loopback timed out. The repository check uses actual HTTP services on the hosted runner. |
| Docker Compose startup | Docker was unavailable on the verification machine. Container startup remains unverified. |

The Python coverage includes PDF size and type validation, evidence extraction, findings persistence, annotation coordinates and report exports. The new Chrome checks used the production static build and a local Playwright request adapter, which exercises rendering and API behavior through a distinct transport.

Environment used for the local checks: Python 3.12, scikit-learn 1.9.1, Node.js 24 and the recovered frontend dependencies. The supported setup uses the checked-in lockfile and Node.js 22. [Machine-readable results](evaluation.json)
