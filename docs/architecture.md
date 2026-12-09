# BridgeAI system architecture

## Presentation view

```mermaid
flowchart LR
    fhwa["FHWA 2025 inventory"] --> research["Validation and offline ML"]
    research --> data["SQLite and model files"]
    reviewer["Reviewer"] <--> dash["Next.js dashboard"]
    dash <--> api["FastAPI"]
    api --> data
```

## Offline data and ML

```mermaid
flowchart TD
    archive["FHWA ZIP"] --> parse["Verify archive, schema, labels and units"]
    parse --> sample["Remove ambiguous and original sample IDs"]
    sample --> sqlite[("SQLite · inventory, inspections, samples, provenance")]
    sqlite --> split["Split fresh bridge IDs"]
    split --> fit["Fit pipelines and compare weighted validation AP"]
    fit --> cal["Fit and select probability mapping"]
    cal --> cutoff["Select cutoff on dedicated data"]
    cutoff --> test["Score untouched test and compute importance"]
    test --> files[("Local model, metrics, curves and predictions")]
    test --> version["SQLite · model version"]
```

`scripts/ingest_nbi.py` owns source validation and persists rows in one transaction. `ml/experiments.py` defines transformations and candidate pipelines. `ml/train.py` owns experimental partitions and model artifacts. `ml/evaluate.py` computes metric math and supports post hoc bootstrap intervals. Training and inference share the raw allowlist in `ml/features.py`.

## Runtime API and document flow

```mermaid
flowchart TD
    ui["Next.js · TypeScript and Tailwind"] <--> route["FastAPI · Pydantic validation"]
    route --> query["SQLAlchemy · paginated inventory lookup"]
    route --> score["Scoring and metadata cache"]
    route --> validate["PDF or image validation and limits"]
    validate --> canonical["PyMuPDF · canonical page and text extraction"]
    canonical --> analyze["OpenCV descriptors and document rules"]
    analyze --> finding["Finding, coordinates and persisted edits"]
    finding --> export["Report PDF, annotated PDF and CSV"]
    query --> db[("SQLite research and review records")]
    finding --> db
    canonical --> documents[("Canonical PDF storage")]
    models[("Estimator and evaluation files")] --> score
```

- **Inventory** uses server pagination and draws only the current page in Leaflet. SQLite persists bridge, inspection and provenance data under a versioned schema.
- **Prediction** validates units and context and checks train-derived input bounds. A process cache reuses the estimator until its file changes. Plan scoring uses the same inference function and keeps its existing persistence behavior.
- **Evaluation** sends aggregate sweeps and curves once per mount. The slider indexes a 101-point grid locally. Test probabilities stay in the model directory. API version checks prevent mixing summaries and curves from different runs.
- **Documents** use canonical page coordinates for extraction, PDF.js overlays and annotated export. Synchronous review accepts trusted local documents under the existing extraction limits.
- **Infrastructure** uses a frontend container, an API container and a named volume. The repository’s CI definition covers Python checks, frontend compilation and browser regressions. The local app has no HTTP auth or task workers.

See the interactive application's **Architecture** page for a compact runtime and training view.

![Architecture page in the production build](architecture-dashboard.jpg)