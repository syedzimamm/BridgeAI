import { PageTitle } from "@/components/Common";

const nodes: [number, number, string, string][] = [
  [140, 12, "Next.js dashboard", "Inventory · PDF review · model charts"],
  [140, 116, "FastAPI", "Request validation and routing"],
  [12, 228, "Document analysis", "PyMuPDF · OpenCV · review rules"],
  [268, 228, "Model inference", "Preprocessing and condition score"],
  [12, 342, "Local storage", "SQLite · canonical PDFs · findings"],
  [268, 342, "Model files", "Estimator · metrics · threshold data"],
  [12, 455, "FHWA 2025 inventory", "Official archive · validated bridge rows"],
  [268, 455, "Offline training", "Split · compare · calibrate · evaluate"],
];

export default function Architecture() {
  return (
    <>
      <PageTitle
        eyebrow="SYSTEM DESIGN"
        title="System architecture"
        description="Runtime requests, document review and offline training run within the local application."
      />
      <div className="model-evaluation-grid">
        <section className="panel model-panel">
          <h2>Component flow</h2>
          <svg
            viewBox="0 0 520 540"
            role="img"
            aria-labelledby="system-title system-description"
            className="architecture-svg"
          >
            <title id="system-title">BridgeAI components</title>
            <desc id="system-description">
              The dashboard exchanges requests with FastAPI. Document analysis
              uses local storage. Prediction loads trained models. FHWA records
              provide both inventory and offline training data.
            </desc>
            <defs>
              <marker
                id="flow-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#ae9aff" />
              </marker>
            </defs>
            <g
              stroke="#ae9aff"
              strokeWidth="2"
              fill="none"
              markerEnd="url(#flow-arrow)"
            >
              <path d="M260 76V116" markerStart="url(#flow-arrow)" />
              <path d="M240 180V202H132V228" />
              <path d="M280 180V202H388V228" />
              <path d="M132 292V342" />
              <path d="M388 342V292" />
              <path d="M132 455V406" />
              <path d="M252 487H268" />
              <path d="M388 455V406" />
            </g>
            {nodes.map(([x, y, title, subtitle]) => (
              <g key={title} transform={"translate(" + x + " " + y + ")"}>
                <rect
                  width="240"
                  height="64"
                  rx="7"
                  fill="#171924"
                  stroke="#46405b"
                />
                <text
                  x="120"
                  y="26"
                  textAnchor="middle"
                  fill="#f1eef8"
                  fontSize="16"
                  fontWeight="600"
                >
                  {title}
                </text>
                <text
                  x="120"
                  y="45"
                  textAnchor="middle"
                  fill="#bec4d5"
                  fontSize="12"
                >
                  {subtitle}
                </text>
              </g>
            ))}
          </svg>
        </section>
        <section className="panel model-panel">
          <h2>Component responsibilities</h2>
          <dl>
            <dt>Frontend</dt>
            <dd>
              Next.js, TypeScript and Tailwind render the dashboard. Leaflet
              maps the current inventory page. PDF.js displays extracted
              evidence and Recharts renders model evaluation.
            </dd>
            <dt>Offline training</dt>
            <dd>
              The importer verifies and samples the official FHWA inventory.
              Scikit-learn fits and validates pipelines, selects calibration and
              a cutoff, then writes model files and measured results.
            </dd>
            <dt>Runtime prediction</dt>
            <dd>
              FastAPI validates the eight inventory inputs, checks model support
              and scores the request with the serialized pipeline.
            </dd>
            <dt>Document processing</dt>
            <dd>
              FastAPI validates the upload. PyMuPDF canonicalizes pages and
              extracts evidence, OpenCV computes sharpness, and document rules
              generate findings and export annotations.
            </dd>
            <dt>Persistence and infrastructure</dt>
            <dd>
              SQLite holds provenance, inventory, inspections, plan reviews and
              model versions. Files live in a local volume. Docker Compose
              defines runtime services and GitHub Actions defines repository
              checks.
            </dd>
          </dl>
        </section>
      </div>
    </>
  );
}
