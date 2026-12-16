# BridgeAI

BridgeAI combines local bridge-document review with a reproducible classification study using the FHWA 2025 National Bridge Inventory. The model estimates association with recorded Poor condition from eight inventory fields. Document findings come from traceable review rules. Structural safety requires a licensed engineer’s assessment.

## Independent research preview

On Windows run `.\start-research.cmd` from this directory to reuse a downloaded 2025 archive and launch on port 3010 with a separate volume. [Setup, archived comparisons and experimental protocol](docs/reliability-v2.md). Results below describe the earlier study. New candidates and selection rules can change them.

## Run the application

### Docker

Use a distinct Compose project for the research dataset so an existing database and its reports remain available in their original project.

```sh
docker compose -p bridgeai-research up --build -d
docker compose -p bridgeai-research exec backend python -m scripts.ingest_nbi --research-size 50000 --seed 57
docker compose -p bridgeai-research exec backend python -m ml.train
docker compose -p bridgeai-research exec backend python -m ml.evaluate --bootstrap
```

Open <http://localhost:3000>. The API schema is at <http://localhost:8000/docs>. The app supports inventory, document and model empty states before provisioning. The Compose volume stores the SQLite database, canonical uploads and model files locally. Use the same project name when restarting it.

### Native setup

Use Python 3.12, Node.js 22 and pnpm 11.19.0. Run these commands from a fresh checkout. If you have a legacy database, set `DATA_DIR` to a separate empty directory for ingestion, training and the API. If you use `DATABASE_URL` as well, point it to a fresh database.

```sh
python -m venv .venv
source .venv/bin/activate
# On Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
corepack enable
corepack prepare pnpm@11.19.0 --activate
pnpm --dir frontend install --frozen-lockfile
python -m scripts.ingest_nbi --research-size 50000 --seed 57
python -m ml.train
python -m ml.evaluate --bootstrap
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In a second terminal, run `pnpm --dir frontend dev` and open <http://localhost:3000>. To pass a downloaded archive, add `--archive /path/to/2025Del.zip` to the ingestion command. Environment settings are in [.env.example](.env.example). Set `BACKEND_URL` before the Next.js build when targeting a different API address.

## Explore BridgeAI

- **AI Model → Summary** displays the fixed held-out scores and raw confusion matrix. **Predict** scores confirmed 2025 inventory inputs. Example software-demo inputs are age 50, length 30 m, width 10 m, maximum span 15 m, ADT 100, main spans 2, material 3 and design 02.
- **AI Model → Threshold** uses a dedicated selection partition. Change the cutoff, compare precision and recall, and inspect how the raw confusion matrix changes. The held-out report stays fixed at the cutoff selected before test scoring.
- **AI Model → Comparisons / Evidence** shows measured model comparisons, score calibration, global permutation importance and subgroup sample sizes.
- **Bridge Database** filters and pages through real inventory records. The map plots the current result page. Its external tiles are served by OpenStreetMap.
- **Analyze Plans** accepts [sample-plan.pdf](docs/sample-plan.pdf), a synthetic software fixture. Select the conflicting dimension on page 2, zoom to its evidence, update the review status, and reopen the record under **Reports**. Download annotated PDF, findings PDF or CSV. See [document review rules](docs/review-rules.md).

The threshold screenshot comes from the upgraded build using the 50,000-record research sample. The inventory and document-review screenshots show the original application.

![Verified threshold simulator](docs/threshold-simulator.jpg)

![BridgeAI inventory overview](docs/overview.png)

![Evidence-backed document review](docs/review.png)

## Architecture

```mermaid
flowchart LR
    source["FHWA 2025 archive"] --> ingest["Validate and sample"]
    ingest --> store["Local research data"]
    store --> train["Train and evaluate"]
    train --> artifact["Model and evaluation files"]
    subgraph Runtime
        ui["Next.js dashboard"] <--> api["FastAPI"]
        api --> pdf["PDF review and export"]
    end
    api --> store
    artifact --> api
    pdf --> store
```

Next.js, TypeScript, Tailwind, Recharts, Leaflet and PDF.js power the frontend. FastAPI, SQLAlchemy, SQLite, PyMuPDF and OpenCV power the backend. Training uses scikit-learn on CPU. Compose defines the runtime and GitHub Actions defines repository checks. See [engineering architecture](docs/architecture.md).

## Research results

The importer processed 624,193 source rows. After excluding all occurrences of two ambiguous bridge IDs, the eligible inventory held 41,684 Poor, 309,727 Fair and 272,778 Good records. The new experiment excludes every bridge in the original seed-42 sample, then draws 50,000 unique remaining bridges with seed 57. The training sample contains 15,000 Poor, 17,500 Fair and 17,500 Good records. Inverse sampling weights target the remaining eligible inventory, whose Poor prevalence is approximately 5.24%.

The model uses age, length, width, maximum span, ADT, main spans, material and design. Five derived geometric and traffic measurements are computed inside selected candidate pipelines. The experiment locks the estimator, calibration method and cutoff on separate partitions before scoring 5,000 fresh test records.

| Same held-out set | Cutoff | Accuracy | Balanced accuracy | Precision | Recall | F1 | Average precision | ROC AUC | Brier |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Majority | 0.50 | 94.76% | 50.00% | Undefined | 0.00% | 0.00% | 5.24% | 0.500 | 0.05239 |
| Previous Random Forest configuration, refitted | 0.50 | 94.56% | 52.48% | 37.08% | 5.47% | 9.53% | 21.99% | 0.837 | 0.04620 |
| Selected Random Forest with derived features | 0.50 | 94.63% | 52.10% | 39.39% | 4.60% | 8.24% | 21.48% | 0.836 | 0.04586 |
| Selected model at the locked research cutoff | 0.18 | 89.07% | 68.26% | 22.66% | 45.00% | 30.15% | 21.48% | 0.836 | 0.04586 |

The 97% target was unmet. The selected estimator had the best validation average precision and slightly lower held-out average precision than the previous estimator configuration. The higher recall at 0.18 is an operating tradeoff accompanied by more false positives. The saved results include both weighted metrics and unweighted counts.

[Experiment results](docs/evaluation.json) · [Original results](docs/evaluation-legacy.json) · [Methodology](docs/methodology.md) · [Model card](docs/model-card.md) · [Interview guide](docs/interview-guide.md)

## API and generated files

| Route | Purpose |
|---|---|
| `GET /api/model/metrics` | Version, split counts, provenance, fixed held-out metrics and permutation importance |
| `GET /api/model/evaluation` | Aggregate validation curves, cutoff grid, calibration comparison and fixed baseline metrics |
| `POST /api/model/predict` | Validate and score eight confirmed 2025 inputs, without storing the request |
| `GET /api/overview`, `GET /api/bridges` | Inventory summary and paginated bridge records |
| `/api/plans`, `/api/findings`, `/api/reports` | Upload, review, persistence and export |

The generated SQLite database, probability arrays, split IDs, estimator, raw archive and real uploads are excluded from Git. The committed evaluation is a compact measured report. The older root ZIP and Git bundle are historical snapshots, preserved for provenance. Use the checked-out source tree for this version.

## Verify

```sh
python -m ruff check backend ml scripts tests
python -m pytest -q
pnpm --dir frontend lint
pnpm --dir frontend typecheck
pnpm --dir frontend test
pnpm --dir frontend build
pnpm --dir frontend exec playwright install chromium
# With both services running:
pnpm --dir frontend exec playwright test
# After ingesting and training:
BRIDGE_REAL_DATA_TEST=1 python -m pytest -q
BRIDGE_REAL_DATA_TEST=1 pnpm --dir frontend exec playwright test
```

On PowerShell, set `$env:BRIDGE_REAL_DATA_TEST='1'` before the real-data commands.

## Scope, sources and licensing

The single-user app runs locally. It has no authentication, tenant isolation or OCR. Map tiles require network access. Keep uploaded documents and joblib files from trusted sources. Document rules surface evidence conflicts and missing information. The cohort covers one inventory year, and subgroup estimates use the same cross-sectional test split.

Sources: [FHWA archive](https://www.fhwa.dot.gov/bridge/nbi/ascii2025.cfm), [NBI field definitions](https://www.fhwa.dot.gov/bridge/nbi/format.cfm), [FHWA condition definitions](https://www.fhwa.dot.gov/bridge/britab.cfm). Implementation uses the existing [scikit-learn](https://github.com/scikit-learn/scikit-learn), [Recharts](https://github.com/recharts/recharts), [Playwright](https://github.com/microsoft/playwright), [pytest](https://github.com/pytest-dev/pytest) and [Ruff](https://github.com/astral-sh/ruff) dependencies, with [Mermaid](https://github.com/mermaid-js/mermaid) for GitHub diagrams. The application is AGPL-3.0-only. Dependency licenses and FHWA attribution apply separately.
