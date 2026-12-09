"use client";
import Link from "next/link";
import { ArrowUpRight, Database, ShieldCheck, ScanLine } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from "recharts";
import { useData, Overview, Metrics } from "@/lib/api";
import { PageTitle, ErrorBox, Empty } from "@/components/Common";
import { modelName } from "@/lib/model";
export default function Home() {
  const { data, error } = useData<Overview>("/overview");
  const model = useData<Metrics>("/model/metrics");
  const chart = ["Poor", "Fair", "Good"].map((name) => ({
    name,
    count: data?.counts[name] || 0,
  }));
  return (
    <>
      <PageTitle
        eyebrow="YOUR WORKSPACE, AT A GLANCE"
        title="Bridge intelligence. Grounded in evidence."
        description="Explore real bridge records and bring clarity to your plan review."
        action={
          <Link className="button" href="/analyze">
            Analyze a plan <ArrowUpRight size={17} />
          </Link>
        }
      />
      <ErrorBox error={error} />
      <section className="stats">
        <div className="stat">
          <Database />
          <span>Real bridge records</span>
          <strong>{data ? data.total.toLocaleString() : "—"}</strong>
          <small>Reproducible FHWA sample</small>
        </div>
        <div className="stat">
          <ScanLine />
          <span>Poor-condition records</span>
          <strong>
            {data ? (data.counts.Poor || 0).toLocaleString() : "—"}
          </strong>
          <small>Condition ratings, not failures</small>
        </div>
        <div className="stat">
          <ShieldCheck />
          <span>Held-out PR-AUC</span>
          <strong>
            {model.data?.test ? model.data.test.pr_auc.toFixed(3) : "—"}
          </strong>
          <small>Weighted to source prevalence</small>
        </div>
      </section>
      <section className="panel model-panel">
        <h2>Inventory model</h2>
        {model.data?.test ? (
          <p>
            {modelName(model.data.winner)} · model version{" "}
            <code>{model.data.id}</code> ·{" "}
            <Link href="/model">Open evaluation</Link>
          </p>
        ) : (
          <p>
            {model.error ||
              "Model results become available after research training."}
          </p>
        )}
      </section>
      <div className="grid-two">
        <section className="panel">
          <div className="panel-title">
            <h3>Inventory composition</h3>
            <span className="badge">2025 SAMPLE</span>
          </div>
          <p>Condition-stratified sample · not national proportions</p>
          {data?.total ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height={210}>
                <BarChart
                  data={chart}
                  layout="vertical"
                  margin={{ left: 10, right: 30 }}
                >
                  <XAxis type="number" stroke="#758096" fontSize={11} />
                  <YAxis
                    dataKey="name"
                    type="category"
                    stroke="#b6bdd0"
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#141827",
                      border: "1px solid #30354b",
                      borderRadius: 8,
                    }}
                  />
                  <Bar
                    dataKey="count"
                    radius={[0, 5, 5, 0]}
                    barSize={25}
                    isAnimationActive={false}
                  >
                    {["#ef6678", "#dfb968", "#6fc6a7"].map((c) => (
                      <Cell key={c} fill={c} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty>
              Database not populated. Run the FHWA ingestion command in the
              README.
            </Empty>
          )}
        </section>
        <section className="panel">
          <div className="panel-title">
            <h3>Recent document reviews</h3>
            <Link href="/reports">View all ↗</Link>
          </div>
          {data?.recent.length ? (
            data.recent.map((p) => (
              <Link
                className="document-row"
                href={`/analyze?id=${p.id}`}
                key={p.id}
              >
                <span className="file-icon">
                  <ScanLine size={20} />
                </span>
                <div>
                  <strong>{p.filename}</strong>
                  <small>
                    {p.pages} pages ·{" "}
                    {new Date(p.created_at).toLocaleDateString()}
                  </small>
                </div>
                <span className="badge">{p.status}</span>
              </Link>
            ))
          ) : (
            <Empty>
              No documents yet. Upload a plan to begin an evidence-backed
              review.
            </Empty>
          )}
        </section>
      </div>
      <div className="notice">
        <ShieldCheck size={20} />
        <div>
          <strong>A review aid, with clear boundaries.</strong>
          <p>
            Document conflicts and missing information are distinct from
            structural hazards. No automated result certifies a bridge as safe.
          </p>
        </div>
      </div>
    </>
  );
}
