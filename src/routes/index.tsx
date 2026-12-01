import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  CircleGauge,
  Clock3,
  Database,
  Download,
  Gauge,
  HeartHandshake,
  Layers3,
  LayoutDashboard,
  ListChecks,
  MessageSquareWarning,
  Radio,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Star,
  Timer,
  TrendingUp,
  Upload,
  UsersRound,
  X,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { corr, download, grp, insights, load, stat, type R, type Row } from "@/lib/analytics";
import {
  emptyMapping,
  parseFlexibleRows,
  profileRows,
  suggestMapping,
  type FieldKey,
  type Mapping,
  type PendingImport,
} from "@/lib/data-intake";
import { churnRisk, priorityActions, riskCounts } from "@/lib/retention";
import { f1 } from "@/lib/summary";
import { Badge, Card, DataNeeded, GroupTable, H, Kpi } from "@/components/dashboard/ui";
import { TrendSummary } from "@/components/dashboard/TrendSummary";
import { AIRecommendations } from "@/components/dashboard/AIRecommendations";
import { DataManager } from "@/components/dashboard/DataManager";
import { ProblemSolutions } from "@/components/dashboard/ProblemSolutions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sentinel CX — Complaint & Retention Analytics" },
      {
        name: "description",
        content:
          "Futuristic customer complaint intelligence, response performance and retention analytics powered by your real data.",
      },
      { property: "og:title", content: "Sentinel CX — Complaint & Retention Analytics" },
      {
        property: "og:description",
        content:
          "Explore complaint drivers, customer risk signals and data-grounded AI retention recommendations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: App,
});

const NAV = [
  { label: "Data Management", icon: Database, caption: "Import, map and validate source data" },
  { label: "Overview", icon: LayoutDashboard, caption: "Enterprise command center" },
  {
    label: "Complaint Intelligence",
    icon: BrainCircuit,
    caption: "Drivers, channels and unresolved patterns",
  },
  {
    label: "Customer Insights",
    icon: UsersRound,
    caption: "Satisfaction and potential churn signals",
  },
  { label: "Response Performance", icon: Gauge, caption: "Speed, efficiency and outcomes" },
  { label: "AI Recommendations", icon: Sparkles, caption: "Evidence-grounded retention actions" },
] as const;

// Data Management is the landing module: every other module stays empty until a file is imported.
const PAGE = {
  data: 0,
  overview: 1,
  intelligence: 2,
  customers: 3,
  response: 4,
  ai: 5,
} as const;

const FILTERS = [
  ["reg", "Region"],
  ["ch", "Channel"],
  ["type", "Complaint type"],
  ["prod", "Product category"],
  ["status", "Status"],
  ["q", "Quarter"],
  ["agent", "Agent"],
] as const;
type FilterKey = (typeof FILTERS)[number][0];

const axis = { stroke: "var(--muted-foreground)", fontSize: 10, tickLine: false, axisLine: false };
const tooltip = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    fontSize: 12,
    color: "var(--foreground)",
  },
  labelStyle: { color: "var(--foreground)" },
  itemStyle: { color: "var(--muted-foreground)" },
  cursor: { fill: "var(--muted)" },
};
const grid = <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" vertical={false} />;
const unresolvedRows = (rows: R[]) =>
  rows.filter((row) => row.status && !["resolved", "closed"].includes(row.status.toLowerCase()));
const statusTone = (status: string) => {
  const normalized = status.toLowerCase();
  if (normalized === "resolved" || normalized === "closed") return "text-success";
  if (normalized === "escalated") return "text-destructive";
  if (normalized === "pending") return "text-warning";
  return "text-primary";
};

function NoDataYet({ onImport }: { onImport: () => void }) {
  return (
    <Card title="No dataset loaded" description="Analytics stay empty until a file is imported.">
      <div className="flex flex-wrap items-center gap-4">
        <p className="mr-auto max-w-xl text-sm leading-relaxed text-muted-foreground">
          Upload a CSV or Excel file, confirm the column mapping, and every module fills in from
          your own data. Nothing is calculated or shown before that.
        </p>
        <button className="btn-primary" onClick={onImport}>
          <Upload size={14} />
          Open Data Management
        </button>
      </div>
    </Card>
  );
}

export function App() {
  const [page, setPage] = useState<number>(PAGE.data);
  const [raw, setRaw] = useState<Row[]>([]);
  const [mapping, setMapping] = useState<Mapping>(emptyMapping());
  const [sourceName, setSourceName] = useState("");
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [filt, setFilt] = useState<Record<string, string>>({});
  const [importError, setImportError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const globalFileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parseFlexibleRows(raw, mapping), [raw, mapping]);
  const currentProfile = useMemo(() => (raw.length ? profileRows(raw) : null), [raw]);
  const all = parsed.data;
  const has = (key: FieldKey) => parsed.available.includes(key);
  const rows = useMemo(
    () => all.filter((row) => FILTERS.every(([key]) => !filt[key] || row[key] === filt[key])),
    [all, filt],
  );
  const stats = stat(rows);
  const months = useMemo(
    () =>
      grp(
        rows.filter((row) => row.m),
        (row) => row.m,
      ).sort((a, b) => (a.k < b.k ? -1 : 1)),
    [rows],
  );
  const active = Object.entries(filt).filter(([, value]) => value);
  const filterText = active
    .map(([key, value]) => `${FILTERS.find(([field]) => field === key)?.[1] ?? key}: ${value}`)
    .join(", ");
  const risks = useMemo(() => churnRisk(rows), [rows]);
  const riskDistribution = riskCounts(risks);
  const highRisks = risks.filter((risk) => risk.level === "High");
  const actions = useMemo(() => priorityActions(rows), [rows]);
  const unresolved = unresolvedRows(rows);
  const responseBuckets = (
    [
      ["≤1 d", 0, 1],
      ["1–2 d", 1, 2],
      ["2–3 d", 2, 3],
      ["3–4 d", 3, 4],
      ["4–5 d", 4, 5],
      ["5–7 d", 5, 7],
      [">7 d", 7, Number.POSITIVE_INFINITY],
    ] as [string, number, number][]
  ).map(([label, low, high]) => {
    const group = rows.filter(
      (row) =>
        (Number.isFinite(row.rt) && row.rt > low && row.rt <= high) ||
        (Number.isFinite(row.rt) && low === 0 && row.rt >= 0 && row.rt <= high),
    );
    return { k: label, n: group.length, score: stat(group).score };
  });

  const options = (key: FilterKey) =>
    [...new Set(all.map((row) => row[key]).filter(Boolean))].sort();

  const handleFile = async (file: File) => {
    setProcessing(true);
    setImportError("");
    try {
      const imported = await load(file);
      const profile = profileRows(imported);
      setPending({
        name: file.name,
        rows: imported,
        profile,
        mapping: suggestMapping(profile.columns.map((column) => column.name)),
      });
      setPage(PAGE.data);
    } catch (error) {
      setImportError(
        error instanceof Error
          ? `Could not read ${file.name}: ${error.message}`
          : `Could not read ${file.name}. Check that it is a valid CSV or Excel file.`,
      );
    } finally {
      setProcessing(false);
    }
  };

  const loadSample = async () => {
    setProcessing(true);
    setImportError("");
    try {
      const rows = await load("/complaints.csv");
      const profile = profileRows(rows);
      setPending({
        name: "complaints.csv · bundled 500-row sample",
        rows,
        profile,
        mapping: suggestMapping(profile.columns.map((column) => column.name)),
      });
    } catch {
      setImportError("Could not open the bundled sample dataset. Import your own file instead.");
    } finally {
      setProcessing(false);
    }
  };

  const confirmImport = () => {
    if (!pending) return;
    setRaw(pending.rows);
    setMapping(pending.mapping);
    setSourceName(pending.name);
    setFilt({});
    setPending(null);
    setImportError("");
    setPage(PAGE.overview);
  };

  const dataManager = (
    <DataManager
      sourceName={sourceName}
      currentRows={raw}
      currentProfile={currentProfile}
      currentMapping={mapping}
      quality={parsed.q}
      pending={pending}
      processing={processing}
      error={importError}
      onFile={handleFile}
      onPending={setPending}
      onConfirm={confirmImport}
      onCancel={() => setPending(null)}
      onSample={loadSample}
    />
  );

  const body = () => {
    if (page === PAGE.data) return dataManager;
    if (!raw.length) return <NoDataYet onImport={() => setPage(PAGE.data)} />;
    if (!all.length) {
      return (
        <Card title="No usable records">
          <div className="flex flex-wrap items-center gap-4">
            <p className="mr-auto max-w-xl text-sm leading-relaxed text-muted-foreground">
              The active file has no valid rows or no analytical fields mapped. Your data has not
              been replaced silently.
            </p>
            <button className="btn-primary" onClick={() => setPage(PAGE.data)}>
              <Upload size={14} />
              Open Data Management
            </button>
          </div>
        </Card>
      );
    }
    if (!rows.length) {
      return (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="No complaints match these filters">
            <p className="text-sm text-muted-foreground">
              Clear one or more filters to restore the analytics. The active dataset still contains{" "}
              {all.length} records.
            </p>
            <button className="btn-secondary mt-4" onClick={() => setFilt({})}>
              <X size={14} />
              Clear filters
            </button>
          </Card>
          <TrendSummary rows={rows} filters={filterText} />
        </div>
      );
    }

    if (page === PAGE.overview) {
      const statuses = has("status")
        ? grp(
            rows.filter((row) => row.status),
            (row) => row.status,
          ).slice(0, 4)
        : [];
      return (
        <div className="space-y-4">
          <section className="panel scan-line fade-up relative overflow-hidden p-5 md:p-6">
            <div className="relative z-10 flex flex-wrap items-center gap-5">
              <div className="mr-auto">
                <div className="eyebrow flex items-center gap-2 text-primary">
                  <Radio size={12} />
                  LIVE CUSTOMER SIGNALS
                </div>
                <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight md:text-3xl">
                  Complaint command center
                </h2>
                <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted-foreground">
                  Monitor complaint volume, service quality and retention signals from one
                  continuously filtered dataset.
                </p>
              </div>
              <div className="flex gap-6 border-l border-border pl-5">
                <div>
                  <div className="eyebrow">Data health</div>
                  <div className="mt-1 flex items-center gap-2 text-sm text-success">
                    <CheckCircle2 size={15} />
                    Validated
                  </div>
                </div>
                <div>
                  <div className="eyebrow">Scope</div>
                  <div className="mt-1 font-mono text-sm">
                    {rows.length} / {all.length}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Kpi
              label="Total complaints"
              value={stats.n}
              sub="Records after active filters"
              icon={MessageSquareWarning}
            />
            <Kpi
              label="Customer satisfied"
              value={has("sat") ? `${f1(stats.sat)}%` : "N/A"}
              sub={has("sat") ? "Known satisfaction responses" : "Map Customer satisfied"}
              icon={HeartHandshake}
              tone="success"
            />
            <Kpi
              label="Avg satisfaction score"
              value={has("score") ? f1(stats.score) : "N/A"}
              sub={has("score") ? "Observed score scale" : "Map Satisfaction score"}
              icon={Star}
              tone="purple"
            />
            <Kpi
              label="Avg response time"
              value={has("rt") ? `${f1(stats.rt)} d` : "N/A"}
              sub={has("rt") ? "Across valid response times" : "Map Response time"}
              icon={Timer}
              tone="warning"
            />
          </div>

          {has("status") && (
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {statuses.map((status) => (
                <div
                  key={status.k}
                  className="panel panel-hover flex items-center justify-between px-4 py-3"
                >
                  <div>
                    <div className="eyebrow">{status.k}</div>
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      {((status.n / rows.length) * 100).toFixed(1)}% of filtered cases
                    </div>
                  </div>
                  <div
                    className={`font-display text-2xl font-semibold tabular-nums ${statusTone(status.k)}`}
                  >
                    {status.n}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card
              title="Complaint volume over time"
              description="Monthly record count from the active filter scope"
            >
              {has("date") && months.length ? (
                <H>
                  <AreaChart data={months}>
                    <defs>
                      <linearGradient id="volumeFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    {grid}
                    <XAxis dataKey="k" {...axis} />
                    <YAxis {...axis} />
                    <Tooltip {...tooltip} />
                    <Area
                      type="monotone"
                      dataKey="n"
                      stroke="var(--chart-1)"
                      strokeWidth={2.5}
                      fill="url(#volumeFill)"
                    />
                  </AreaChart>
                </H>
              ) : (
                <DataNeeded fields="a valid Complaint date" />
              )}
            </Card>
            <Card title="Satisfaction trend" description="Percentage marked satisfied by month">
              {has("date") && has("sat") && months.length ? (
                <H>
                  <LineChart data={months}>
                    {grid}
                    <XAxis dataKey="k" {...axis} />
                    <YAxis domain={[0, 100]} {...axis} />
                    <Tooltip {...tooltip} />
                    <Line
                      type="monotone"
                      dataKey="sat"
                      stroke="var(--chart-2)"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: "var(--chart-2)" }}
                    />
                  </LineChart>
                </H>
              ) : (
                <DataNeeded fields="Complaint date and Customer satisfied" />
              )}
            </Card>
            <Card title="Complaint drivers" description="Highest-volume complaint categories">
              {has("type") ? (
                <H>
                  <BarChart
                    data={grp(
                      rows.filter((row) => row.type),
                      (row) => row.type,
                    ).slice(0, 8)}
                    layout="vertical"
                  >
                    <XAxis type="number" {...axis} />
                    <YAxis type="category" dataKey="k" width={105} {...axis} />
                    <Tooltip {...tooltip} />
                    <Bar dataKey="n" fill="var(--chart-1)" radius={[0, 5, 5, 0]} />
                  </BarChart>
                </H>
              ) : (
                <DataNeeded fields="Complaint type" />
              )}
            </Card>
            <Card title="Resolution landscape" description="Complaint counts by current status">
              {has("status") ? (
                <H>
                  <BarChart
                    data={grp(
                      rows.filter((row) => row.status),
                      (row) => row.status,
                    )}
                  >
                    {grid}
                    <XAxis dataKey="k" {...axis} />
                    <YAxis {...axis} />
                    <Tooltip {...tooltip} />
                    <Bar dataKey="n" fill="var(--chart-2)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </H>
              ) : (
                <DataNeeded fields="Status" />
              )}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Key findings" description="Computed directly from the filtered records">
              <ol className="grid gap-3">
                {insights(rows).map((finding, index) => (
                  <li key={index} className="flex gap-3 text-sm leading-relaxed">
                    <span className="mt-0.5 rounded-md border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] text-primary">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>{finding}</span>
                  </li>
                ))}
              </ol>
            </Card>
            <TrendSummary rows={rows} filters={filterText} />
          </div>
        </div>
      );
    }

    if (page === PAGE.intelligence) {
      const types = grp(
        rows.filter((row) => row.type),
        (row) => row.type,
      );
      const channels = grp(
        rows.filter((row) => row.ch),
        (row) => row.ch,
      );
      const products = grp(
        rows.filter((row) => row.prod),
        (row) => row.prod,
      );
      return (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <Kpi
              label="Leading complaint driver"
              value={types[0]?.k ?? "N/A"}
              sub={types[0] ? `${types[0].n} complaints in filtered scope` : "Map Complaint type"}
              icon={BrainCircuit}
            />
            <Kpi
              label="Highest-volume channel"
              value={channels[0]?.k ?? "N/A"}
              sub={channels[0] ? `${channels[0].n} complaints received` : "Map Channel"}
              icon={Radio}
              tone="purple"
            />
            <Kpi
              label="Most complained product"
              value={products[0]?.k ?? "N/A"}
              sub={
                products[0]
                  ? `${products[0].n} complaints · volume, not sales rate`
                  : "Map Product category"
              }
              icon={Layers3}
              tone="warning"
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card
              title="Channel complaint volume"
              description="Where complaints enter the service operation"
            >
              {has("ch") ? (
                <H>
                  <BarChart data={channels}>
                    {grid}
                    <XAxis dataKey="k" {...axis} />
                    <YAxis {...axis} />
                    <Tooltip {...tooltip} />
                    <Bar dataKey="n" fill="var(--chart-1)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </H>
              ) : (
                <DataNeeded fields="Channel" />
              )}
            </Card>
            <Card
              title="Product complaint volume"
              description="Counts only; a true complaint rate requires sales or customer denominators"
            >
              {has("prod") ? (
                <H>
                  <BarChart data={products.slice(0, 8)} layout="vertical">
                    <XAxis type="number" {...axis} />
                    <YAxis type="category" dataKey="k" width={105} {...axis} />
                    <Tooltip {...tooltip} />
                    <Bar dataKey="n" fill="var(--chart-2)" radius={[0, 5, 5, 0]} />
                  </BarChart>
                </H>
              ) : (
                <DataNeeded fields="Product category" />
              )}
            </Card>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {has("type") ? (
              <GroupTable title="By complaint type" rows={types} />
            ) : (
              <Card title="By complaint type">
                <DataNeeded fields="Complaint type" />
              </Card>
            )}
            {has("ch") ? (
              <GroupTable title="By channel" rows={channels} />
            ) : (
              <Card title="By channel">
                <DataNeeded fields="Channel" />
              </Card>
            )}
            {has("reg") ? (
              <GroupTable
                title="By region"
                rows={grp(
                  rows.filter((row) => row.reg),
                  (row) => row.reg,
                )}
              />
            ) : (
              <Card title="By region">
                <DataNeeded fields="Region" />
              </Card>
            )}
            {has("prod") ? (
              <GroupTable title="By product category" rows={products} />
            ) : (
              <Card title="By product category">
                <DataNeeded fields="Product category" />
              </Card>
            )}
            {has("agent") ? (
              <GroupTable
                title="By agent"
                rows={grp(
                  rows.filter((row) => row.agent),
                  (row) => row.agent,
                )}
              />
            ) : (
              <Card title="By agent">
                <DataNeeded fields="Assigned agent" />
              </Card>
            )}
            {has("q") || has("date") ? (
              <GroupTable
                title="By quarter"
                rows={grp(
                  rows.filter((row) => row.q),
                  (row) => row.q,
                ).sort((a, b) => (a.k < b.k ? -1 : 1))}
              />
            ) : (
              <Card title="By quarter">
                <DataNeeded fields="Quarter or Complaint date" />
              </Card>
            )}
          </div>
          {has("status") && has("type") ? (
            <GroupTable
              title="Unresolved complaint patterns"
              rows={grp(
                unresolved.filter((row) => row.type),
                (row) => row.type,
              )}
              description={`${unresolved.length} unresolved complaints in the filtered scope · statuses other than Resolved and Closed`}
            />
          ) : (
            <Card title="Unresolved complaint patterns">
              <DataNeeded fields="Status and Complaint type" />
            </Card>
          )}
        </div>
      );
    }

    if (page === PAGE.customers) {
      const scoreDistribution = [1, 2, 3, 4, 5].map((score) => ({
        k: String(score),
        n: rows.filter((row) => row.score === score).length,
      }));
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Kpi
              label="High-risk signals"
              value={highRisks.length}
              sub="Complaints with 2+ negative signals"
              icon={ShieldAlert}
              tone="warning"
            />
            <Kpi
              label="High-risk share"
              value={`${f1((highRisks.length / rows.length) * 100)}%`}
              sub="Potential risk, not observed churn"
              icon={TrendingUp}
            />
            <Kpi
              label="Marked unsatisfied"
              value={rows.filter((row) => row.sat === false).length}
              sub="Explicit negative responses only"
              icon={HeartHandshake}
              tone="purple"
            />
            <Kpi
              label="Unresolved complaints"
              value={unresolved.length}
              sub="Status other than Resolved / Closed"
              icon={AlertTriangle}
              tone="warning"
            />
          </div>
          <Card
            title="Potential churn risk indicators"
            description="A transparent rules-based view: high risk means at least two of unsatisfied, score ≤ 2, unresolved status, or slower-than-average response."
          >
            <div className="grid gap-4 lg:grid-cols-2">
              <H h={230}>
                <PieChart>
                  <Pie
                    data={riskDistribution}
                    dataKey="n"
                    nameKey="k"
                    innerRadius={62}
                    outerRadius={88}
                    paddingAngle={4}
                    stroke="var(--card)"
                  >
                    {riskDistribution.map((entry, index) => (
                      <Cell
                        key={entry.k}
                        fill={
                          index === 0
                            ? "var(--chart-5)"
                            : index === 1
                              ? "var(--chart-4)"
                              : "var(--chart-3)"
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip {...tooltip} />
                </PieChart>
              </H>
              <div className="flex flex-col justify-center gap-3">
                {riskDistribution.map((entry, index) => (
                  <div
                    key={entry.k}
                    className="flex items-center rounded-lg border border-border/60 bg-background/30 p-3"
                  >
                    <span
                      className={`mr-3 h-2 w-2 rounded-full ${index === 0 ? "bg-destructive" : index === 1 ? "bg-warning" : "bg-success"}`}
                    />
                    <span className="mr-auto text-sm">{entry.k}</span>
                    <span className="font-display text-xl font-semibold">{entry.n}</span>
                    <span className="ml-3 w-12 text-right font-mono text-xs text-muted-foreground">
                      {f1((entry.n / rows.length) * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Satisfaction score distribution" description="Observed scores from 1 to 5">
              {has("score") ? (
                <H>
                  <BarChart data={scoreDistribution}>
                    {grid}
                    <XAxis dataKey="k" {...axis} />
                    <YAxis {...axis} />
                    <Tooltip {...tooltip} />
                    <Bar dataKey="n" fill="var(--chart-2)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </H>
              ) : (
                <DataNeeded fields="Satisfaction score" />
              )}
            </Card>
            <Card
              title="Satisfaction by channel"
              description="Known satisfied responses within each channel"
            >
              {has("ch") && has("sat") ? (
                <H>
                  <BarChart
                    data={grp(
                      rows.filter((row) => row.ch),
                      (row) => row.ch,
                    )}
                  >
                    {grid}
                    <XAxis dataKey="k" {...axis} />
                    <YAxis domain={[0, 100]} {...axis} />
                    <Tooltip {...tooltip} />
                    <Bar dataKey="sat" fill="var(--chart-3)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </H>
              ) : (
                <DataNeeded fields="Channel and Customer satisfied" />
              )}
            </Card>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {has("prod") ? (
              <GroupTable
                title="Product experience"
                rows={grp(
                  rows.filter((row) => row.prod),
                  (row) => row.prod,
                )}
                description="Complaint volume and satisfaction by product"
              />
            ) : (
              <Card title="Product experience">
                <DataNeeded fields="Product category" />
              </Card>
            )}
            {has("reg") ? (
              <GroupTable
                title="Regional experience"
                rows={grp(
                  rows.filter((row) => row.reg),
                  (row) => row.reg,
                )}
                description="Complaint volume and satisfaction by region"
              />
            ) : (
              <Card title="Regional experience">
                <DataNeeded fields="Region" />
              </Card>
            )}
          </div>
          <Card
            title="High-risk complaint queue"
            description="Up to eight records with the most negative service signals; these are follow-up candidates, not confirmed churned customers"
          >
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="eyebrow text-left">
                  <tr>
                    <th className="pb-3 font-normal">Complaint</th>
                    <th className="pb-3 font-normal">Type</th>
                    <th className="pb-3 font-normal">Product</th>
                    <th className="pb-3 font-normal">Response</th>
                    <th className="pb-3 font-normal">Score</th>
                    <th className="pb-3 font-normal">Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {highRisks
                    .sort((a, b) => b.signals.length - a.signals.length)
                    .slice(0, 8)
                    .map((risk) => (
                      <tr key={risk.row.id} className="border-t border-border/60">
                        <td className="py-3 pr-4 font-mono text-xs text-primary">{risk.row.id}</td>
                        <td className="py-3 pr-4">{risk.row.type || "—"}</td>
                        <td className="py-3 pr-4">{risk.row.prod || "—"}</td>
                        <td className="py-3 pr-4 font-mono text-xs">{f1(risk.row.rt)} d</td>
                        <td className="py-3 pr-4 font-mono text-xs">{f1(risk.row.score)}</td>
                        <td className="min-w-72 py-3 text-xs text-muted-foreground">
                          {risk.signals.join(" · ")}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {!highRisks.length && (
              <p className="text-sm text-muted-foreground">
                No complaints currently have two or more negative signals.
              </p>
            )}
          </Card>
        </div>
      );
    }

    if (page === PAGE.response) {
      const escalated = rows.filter((row) => row.status.toLowerCase() === "escalated");
      const lowEfficiency = rows.filter((row) => row.eff.toLowerCase() === "low");
      return (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <Kpi
              label="Response time vs score"
              value={f1(corr(rows))}
              sub="Pearson r · negative means slower, lower"
              icon={CircleGauge}
            />
            <Kpi
              label="Low-efficiency share"
              value={`${f1((lowEfficiency.length / rows.length) * 100)}%`}
              sub="Mapped efficiency value = Low"
              icon={Zap}
              tone="warning"
            />
            <Kpi
              label="Escalated satisfied"
              value={`${f1(stat(escalated).sat)}%`}
              sub={`${escalated.length} escalated complaints`}
              icon={CheckCircle2}
              tone="success"
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Satisfaction by response efficiency">
              {has("eff") && has("sat") ? (
                <H>
                  <BarChart
                    data={grp(
                      rows.filter((row) => row.eff),
                      (row) => row.eff,
                    )}
                  >
                    {grid}
                    <XAxis dataKey="k" {...axis} />
                    <YAxis domain={[0, 100]} {...axis} />
                    <Tooltip {...tooltip} />
                    <Bar dataKey="sat" fill="var(--chart-1)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </H>
              ) : (
                <DataNeeded fields="Response efficiency and Customer satisfied" />
              )}
            </Card>
            <Card title="Satisfaction by status">
              {has("status") && has("sat") ? (
                <H>
                  <BarChart
                    data={grp(
                      rows.filter((row) => row.status),
                      (row) => row.status,
                    )}
                  >
                    {grid}
                    <XAxis dataKey="k" {...axis} />
                    <YAxis domain={[0, 100]} {...axis} />
                    <Tooltip {...tooltip} />
                    <Bar dataKey="sat" fill="var(--chart-3)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </H>
              ) : (
                <DataNeeded fields="Status and Customer satisfied" />
              )}
            </Card>
            <Card
              title="Score by response-time bucket"
              description="Average satisfaction score by observed response days"
            >
              {has("rt") && has("score") ? (
                <H>
                  <BarChart data={responseBuckets}>
                    {grid}
                    <XAxis dataKey="k" {...axis} />
                    <YAxis domain={[0, 5]} {...axis} />
                    <Tooltip {...tooltip} />
                    <Bar
                      dataKey="score"
                      fill="var(--chart-2)"
                      radius={[5, 5, 0, 0]}
                      label={{
                        position: "top",
                        fill: "var(--muted-foreground)",
                        fontSize: 10,
                        formatter: (value: unknown) => Number(value).toFixed(1),
                      }}
                    />
                  </BarChart>
                </H>
              ) : (
                <DataNeeded fields="Response time and Satisfaction score" />
              )}
            </Card>
            <Card title="Response efficiency mix">
              {has("eff") ? (
                <H>
                  <BarChart
                    data={grp(
                      rows.filter((row) => row.eff),
                      (row) => row.eff,
                    )}
                  >
                    {grid}
                    <XAxis dataKey="k" {...axis} />
                    <YAxis {...axis} />
                    <Tooltip {...tooltip} />
                    <Bar dataKey="n" fill="var(--chart-4)" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </H>
              ) : (
                <DataNeeded fields="Response efficiency" />
              )}
            </Card>
          </div>
          {has("agent") ? (
            <GroupTable
              title="Agent response performance"
              rows={grp(
                rows.filter((row) => row.agent),
                (row) => row.agent,
              )}
              description="Volume, satisfaction, score and average response days by assignee"
            />
          ) : (
            <Card title="Agent response performance">
              <DataNeeded fields="Assigned agent" />
            </Card>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <AIRecommendations rows={rows} filters={filterText} />
        <ProblemSolutions rows={rows} filters={filterText} />
        <div className="grid gap-4 lg:grid-cols-5">
          <Card
            title="Priority actions from deterministic rules"
            description="Available without AI; every statement is calculated from the filtered records"
            className="lg:col-span-3"
          >
            {actions.length ? (
              <ol className="space-y-3">
                {actions.map((action, index) => (
                  <li
                    key={index}
                    className="flex gap-3 rounded-xl border border-border/60 bg-background/30 p-4 text-sm leading-relaxed"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 font-mono text-xs text-primary">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>{action}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <DataNeeded fields="Status, Product, Assigned agent or satisfaction fields to calculate priorities" />
            )}
          </Card>
          <Card
            title="Recommendation guardrails"
            description="How this module protects analytical quality"
            className="lg:col-span-2"
          >
            <div className="space-y-4">
              {[
                [
                  ListChecks,
                  "Aggregated data only",
                  "Raw complaint rows are never sent to the AI model.",
                ],
                [
                  CheckCircle2,
                  "Evidence required",
                  "Prompts require a supporting figure from the active dataset.",
                ],
                [
                  ShieldAlert,
                  "No invented churn",
                  "Risk signals are not presented as actual customer churn rates.",
                ],
                [
                  Activity,
                  "Filter aware",
                  "Changing any filter resets recommendations to the new scope.",
                ],
              ].map(([Icon, title, text]) => {
                const GuardIcon = Icon as typeof Activity;
                return (
                  <div key={String(title)} className="flex gap-3">
                    <span className="mt-0.5 rounded-lg bg-secondary/15 p-2 text-secondary">
                      <GuardIcon size={15} />
                    </span>
                    <div>
                      <p className="text-sm font-medium">{String(title)}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {String(text)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
        <Card
          title="Current analytical scope"
          description={filterText || "All records in the active dataset"}
        >
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Complaints", stats.n],
              ["Satisfied", `${f1(stats.sat)}%`],
              ["Avg score", f1(stats.score)],
              ["Avg response", `${f1(stats.rt)} d`],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-border/60 bg-background/30 p-4"
              >
                <div className="eyebrow">{label}</div>
                <div className="mt-2 font-display text-2xl font-semibold">{value}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  };

  const currentNav = NAV[page] ?? NAV[0];
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar/95 p-5 text-sidebar-foreground md:flex">
        <div className="mb-8 flex items-center gap-3 px-1">
          <div className="relative rounded-xl border border-primary/30 bg-primary/10 p-2.5 text-primary">
            <Activity size={22} />
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-success shadow-[0_0_12px_var(--success)]" />
          </div>
          <div>
            <div className="font-display text-lg font-semibold tracking-tight text-sidebar-accent-foreground">
              SENTINEL CX
            </div>
            <div className="font-mono text-[9px] tracking-[0.18em] text-primary">
              RETENTION INTELLIGENCE
            </div>
          </div>
        </div>
        <div className="eyebrow mb-3 px-3">Analytics modules</div>
        <nav className="space-y-1.5" aria-label="Dashboard modules">
          {NAV.map((item, index) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={() => setPage(index)}
                className={`group relative flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-xs transition-all ${page === index ? "border-primary/25 bg-sidebar-accent text-sidebar-accent-foreground" : "border-transparent hover:border-sidebar-border hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"}`}
              >
                {page === index && (
                  <span className="absolute -left-5 h-5 w-0.5 rounded-full bg-primary shadow-[0_0_12px_var(--primary)]" />
                )}
                <Icon size={16} className={page === index ? "text-primary" : ""} />
                <span>{item.label}</span>
                {page === index && <ChevronRight size={13} className="ml-auto text-primary" />}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto rounded-xl border border-sidebar-border bg-background/20 p-4">
          <div
            className={`flex items-center gap-2 font-mono text-[9px] tracking-widest ${all.length ? "text-primary" : "text-muted-foreground"}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${all.length ? "animate-pulse bg-success" : "bg-muted-foreground"}`}
            />
            {all.length ? "DATASET ONLINE" : "AWAITING DATA"}
          </div>
          <div
            className="mt-2 truncate text-xs text-sidebar-accent-foreground"
            title={sourceName || "No dataset loaded"}
          >
            {sourceName || "No dataset loaded"}
          </div>
          <div className="mt-2 flex items-end justify-between">
            <div>
              <div className="font-display text-2xl font-semibold text-sidebar-accent-foreground">
                {all.length}
              </div>
              <div className="text-[10px]">records loaded</div>
            </div>
            <Database size={18} className="text-sidebar-foreground" />
          </div>
          {active.length > 0 && (
            <div className="mt-2 border-t border-sidebar-border pt-2 text-[10px] text-primary">
              {rows.length} records after filters
            </div>
          )}
        </div>
      </aside>

      <main className="scrollbar-thin min-w-0 flex-1 p-4 md:p-6 xl:p-8">
        <nav
          className="scrollbar-thin mb-5 flex gap-2 overflow-x-auto pb-1 md:hidden"
          aria-label="Dashboard modules"
        >
          {NAV.map((item, index) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={() => setPage(index)}
                className={`field inline-flex shrink-0 items-center gap-2 whitespace-nowrap ${page === index ? "border-primary bg-primary/10 text-primary" : ""}`}
              >
                <Icon size={13} />
                {item.label}
              </button>
            );
          })}
        </nav>
        <header className="mb-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="mr-auto min-w-52">
              <div className="eyebrow mb-2 flex items-center gap-2">
                <span>CX ANALYTICS</span>
                <ChevronRight size={10} />
                <span>
                  {String(page + 1).padStart(2, "0")} / {String(NAV.length).padStart(2, "0")}
                </span>
              </div>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
                {currentNav.label}
              </h1>
              <p className="mt-2 text-xs text-muted-foreground">{currentNav.caption}</p>
            </div>
            {page !== PAGE.data && all.length > 0 && (
              <button
                className="field inline-flex items-center gap-1.5"
                onClick={() => setShowFilters(!showFilters)}
              >
                <SlidersHorizontal size={13} />
                Filters
                {active.length > 0 && (
                  <span className="rounded bg-primary px-1.5 font-mono text-[10px] text-primary-foreground">
                    {active.length}
                  </span>
                )}
              </button>
            )}
            {all.length > 0 && (
              <button
                className="btn-secondary"
                onClick={() => download("filtered_complaints.csv", rows)}
              >
                <Download size={13} />
                Export
              </button>
            )}
            <button
              className={page === PAGE.data ? "btn-primary" : "btn-secondary"}
              onClick={() => {
                setPage(PAGE.data);
                globalFileRef.current?.click();
              }}
            >
              <Upload size={13} />
              Import data
              <input
                ref={globalFileRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onClick={(event) => event.stopPropagation()}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleFile(file);
                  event.target.value = "";
                }}
              />
            </button>
          </div>
          {page !== PAGE.data && all.length > 0 && (showFilters || active.length > 0) && (
            <div className="panel fade-up mt-4 flex flex-wrap items-center gap-2 p-3">
              {FILTERS.filter(([key]) => has(key)).map(([key, label]) => (
                <select
                  key={key}
                  aria-label={`Filter ${label}`}
                  className={`field ${filt[key] ? "border-primary bg-primary/5 text-primary" : ""}`}
                  value={filt[key] || ""}
                  onChange={(event) => setFilt({ ...filt, [key]: event.target.value })}
                >
                  <option value="">All {label}</option>
                  {options(key).map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ))}
              {active.length > 0 && (
                <button
                  className="inline-flex items-center gap-1 px-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
                  onClick={() => setFilt({})}
                >
                  <X size={12} />
                  Clear
                </button>
              )}
            </div>
          )}
        </header>
        {body()}
        <footer className="mt-8 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4 text-[10px] text-muted-foreground">
          <span className="mr-auto">SENTINEL CX · Real data. Explainable intelligence.</span>
          <ArrowUpRight size={11} />
          <span>{sourceName || "No dataset loaded"}</span>
        </footer>
      </main>
    </div>
  );
}
