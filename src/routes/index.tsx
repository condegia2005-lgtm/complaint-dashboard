import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LayoutDashboard, Layers, Clock, Database, Download, Upload, SlidersHorizontal, X } from "lucide-react";
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, RefreshCw } from "lucide-react";
import { summarizeTrend } from "@/lib/trend.functions";
import { load, parseRows, grp, stat, insights, corr, download, type R, type Row } from "@/lib/analytics";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Complaint Intelligence — Dashboard" },
      { name: "description", content: "Analyse customer complaints, satisfaction and response times by region, channel and agent." },
      { property: "og:title", content: "Complaint Intelligence — Dashboard" },
      { property: "og:description", content: "Analyse customer complaints, satisfaction and response times." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: App,
});

const NAV = [["Overview", LayoutDashboard], ["Breakdown", Layers], ["Response & Satisfaction", Clock], ["Data", Database]] as const;
const FIELDS = [["reg", "Region"], ["ch", "Channel"], ["type", "Complaint type"], ["prod", "Product category"], ["status", "Status"], ["q", "Quarter"], ["agent", "Agent"]] as const;
const ax = { stroke: "var(--muted-foreground)", fontSize: 11, tickLine: false, axisLine: false };
const tip = { contentStyle: { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }, cursor: { fill: "var(--muted)" } };
const grid = <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />;
const f1 = (v: number) => (isNaN(v) ? "N/A" : v.toFixed(1));

function Card({ t, children, className = "" }: { t?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`panel fade-up p-5 ${className}`}>
      {t && <h3 className="mb-4 font-display text-lg text-foreground">{t}</h3>}
      {children}
    </section>
  );
}
function Kpi({ l, v, s, tone = "default" }: { l: string; v: ReactNode; s: string; tone?: "default" | "accent" }) {
  return (
    <div className={`panel fade-up relative overflow-hidden p-4 ${tone === "accent" ? "bg-primary text-primary-foreground" : ""}`}>
      <div className={`eyebrow ${tone === "accent" ? "text-primary-foreground/70" : ""}`}>{l}</div>
      <div className="mt-2 font-display text-3xl tabular-nums">{v}</div>
      <div className={`mt-1 text-[11px] ${tone === "accent" ? "text-primary-foreground/60" : "text-muted-foreground"}`}>{s}</div>
    </div>
  );
}
const H = ({ children, h = 260 }: { children: ReactNode; h?: number }) => (
  <div style={{ height: h }}><ResponsiveContainer>{children as any}</ResponsiveContainer></div>
);
function Table({ title, rows }: { title: string; rows: ReturnType<typeof grp> }) {
  return (
    <Card t={title}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="eyebrow text-left"><tr><th className="pb-2 font-normal">Group</th><th className="font-normal">Complaints</th><th className="w-1/3 font-normal">Satisfied %</th><th className="font-normal">Avg score</th><th className="font-normal">Avg resp. (d)</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k} className="border-t border-border">
                <td className="py-2 font-medium">{r.k}</td>
                <td className="font-mono text-xs">{r.n}</td>
                <td><div className="flex items-center gap-2"><div className="h-1.5 flex-1 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-accent" style={{ width: `${isNaN(r.sat) ? 0 : r.sat}%` }} /></div><span className="w-10 font-mono text-xs">{f1(r.sat)}</span></div></td>
                <td className="font-mono text-xs">{f1(r.score)}</td>
                <td className="font-mono text-xs">{f1(r.rt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function TrendSummary({ rows, filters }: { rows: R[]; filters: string }) {
  const fn = useServerFn(summarizeTrend);
  const [state, setState] = useState<{ loading: boolean; text: string; error: string | null; key: string }>({ loading: false, text: "", error: null, key: "" });
  const payload = useMemo(() => {
    const t = (g: ReturnType<typeof grp>) => g.map((x) => `${x.k}: n=${x.n}, sat=${f1(x.sat)}%, score=${f1(x.score)}, rt=${f1(x.rt)}d`).join("; ");
    const s = stat(rows);
    return [
      `Tổng: ${s.n} khiếu nại, hài lòng ${f1(s.sat)}%, điểm TB ${f1(s.score)}, phản hồi TB ${f1(s.rt)} ngày, tương quan thời gian-điểm ${f1(corr(rows))}`,
      `Theo tháng: ${t(grp(rows, (r) => r.m).sort((a, b) => (a.k < b.k ? -1 : 1)))}`,
      `Theo loại: ${t(grp(rows, (r) => r.type))}`,
      `Theo trạng thái: ${t(grp(rows, (r) => r.status))}`,
      `Theo kênh: ${t(grp(rows, (r) => r.ch))}`,
      `Theo vùng: ${t(grp(rows, (r) => r.reg))}`,
      `Theo hiệu suất phản hồi: ${t(grp(rows, (r) => r.eff))}`,
    ].join("\n");
  }, [rows]);
  const key = filters + "|" + rows.length;
  const reqId = useRef(0);
  const run = async () => {
    if (!rows.length) return;
    const id = ++reqId.current;
    setState((p) => ({ ...p, loading: true, error: null }));
    const r = await fn({ data: { filters, summary: payload } }).catch(() => ({ text: "", error: "Không tạo được tóm tắt. Vui lòng thử lại." }));
    if (id !== reqId.current) return; // a newer filter selection superseded this reply
    setState({ loading: false, text: r.text, error: r.error, key });
  };
  useEffect(() => {
    if (!rows.length) { reqId.current++; setState({ loading: false, text: "", error: null, key }); return undefined; }
    const t = setTimeout(run, 600);
    return () => clearTimeout(t);
  }, [key]);
  const lines = state.text.split("\n").map((l) => l.trim()).filter(Boolean);
  const stale = state.key !== key;
  return (
    <section className="panel fade-up flex flex-col p-5">
      <div className="mb-1 flex items-center gap-2">
        <Sparkles size={16} className="text-accent" />
        <h3 className="mr-auto font-display text-lg">Tóm tắt xu hướng (AI)</h3>
        <button onClick={run} disabled={state.loading || !rows.length} className="field inline-flex items-center gap-1 text-xs disabled:opacity-50"><RefreshCw size={12} className={state.loading ? "animate-spin" : ""} />Làm mới</button>
      </div>
      <p className="eyebrow mb-4">{filters || "Toàn bộ dữ liệu"} · {rows.length} khiếu nại</p>
      {!rows.length ? <p className="text-sm text-muted-foreground">Không có khiếu nại nào khớp với bộ lọc đang chọn. Hãy nới bớt bộ lọc để xem tóm tắt.</p>
        : state.error ? <p className="text-sm text-destructive">{state.error}</p>
        : state.loading || (stale && !state.text) ? <div className="space-y-2">{[90, 75, 85, 60].map((w) => <div key={w} className="h-3 animate-pulse rounded bg-muted" style={{ width: `${w}%` }} />)}</div>
        : <div className={`space-y-2 text-sm leading-relaxed ${stale ? "opacity-50" : ""}`}>{lines.map((l, i) => l.startsWith("-") || l.startsWith("•")
            ? <div key={i} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" /><span>{l.replace(/^[-•]\s*/, "").replace(/\*\*/g, "")}</span></div>
            : <p key={i} className="font-medium">{l.replace(/\*\*/g, "")}</p>)}</div>}
    </section>
  );
}

function App() {
  const [page, setPage] = useState(0);
  const [raw, setRaw] = useState<Row[]>([]);
  const [filt, setFilt] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const [showF, setShowF] = useState(false);
  useEffect(() => { load("/complaints.csv").then(setRaw).catch(() => setErr("Could not auto-load complaints.csv. Use Data → Upload.")); }, []);
  const P = useMemo(() => parseRows(raw), [raw]);
  const all: R[] = P.data;
  const rows = useMemo(() => all.filter((r) => FIELDS.every(([k]) => !filt[k] || (r as any)[k] === filt[k])), [all, filt]);
  const S = stat(rows);
  const mo = useMemo(() => grp(rows, (r) => r.m).sort((a, b) => (a.k < b.k ? -1 : 1)), [rows]);
  const opts = (k: string) => [...new Set(all.map((r) => (r as any)[k]))].sort();
  const bk = ([["≤1 d", 0, 1], ["1–2 d", 1, 2], ["2–3 d", 2, 3], ["3–4 d", 3, 4], ["4–5 d", 4, 5], ["5–7 d", 5, 7], [">7 d", 7, 99]] as [string, number, number][]).map(([l, lo, hi]) => {
    const g = rows.filter((r) => r.rt > lo - (lo === 0 ? 1 : 0) && r.rt <= hi);
    return { k: `${l} (${g.length})`, score: g.length ? stat(g).score : 0 };
  });
  const cnt = (s: string) => rows.filter((r) => r.status === s).length;
  const active = Object.entries(filt).filter(([, v]) => v);

  const body = () => {
    if (P.missingCols.length) return <Card t="Missing columns">The file lacks: {P.missingCols.join(", ")}</Card>;
    if (page === 3) return (
      <div className="space-y-4">
        <Card t="Data source">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground transition hover:opacity-90">
            <Upload size={14} />Upload a different CSV/Excel with the same columns
            <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRaw(await load(f)); }} />
          </label>
          {P.q && (
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
              {[["Rows in file", P.q.total], ["Used", P.q.used], ["Duplicates removed", P.q.dup], ["Invalid dates", P.q.badDate], ["Invalid numbers", P.q.badNum]].map(([l, v]) => (
                <div key={l} className="rounded-lg bg-muted p-3"><div className="eyebrow">{l}</div><div className="mt-1 font-display text-2xl">{v}</div></div>
              ))}
            </div>
          )}
        </Card>
        <Card t="Columns & missing values">
          <div className="grid gap-x-8 md:grid-cols-2">
            {P.cols.map((c: string) => (
              <div key={c} className="flex justify-between border-t border-border py-2 text-sm"><span>{c}</span><span className={`font-mono text-xs ${P.q?.miss[c] ? "text-destructive" : "text-muted-foreground"}`}>{P.q?.miss[c]} missing</span></div>
            ))}
          </div>
        </Card>
        <Card t="Preview (first 10 rows)">
          <div className="overflow-auto text-xs">
            <table className="w-full"><thead className="eyebrow"><tr>{P.cols.map((c: string) => <th key={c} className="whitespace-nowrap p-2 text-left font-normal">{c}</th>)}</tr></thead>
              <tbody>{raw.slice(0, 10).map((r, i) => <tr key={i} className="border-t border-border">{P.cols.map((c: string) => <td key={c} className="whitespace-nowrap p-2 font-mono">{String(r[c] ?? "")}</td>)}</tr>)}</tbody></table>
          </div>
        </Card>
      </div>
    );
    if (!all.length) return <Card>{err || "Loading data…"}</Card>;
    if (page === 0) return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi tone="accent" l="Total Complaints" v={S.n} s="rows after filters" />
          <Kpi l="Customer Satisfied" v={f1(S.sat) + "%"} s="Customer_Satisfied = Yes ÷ complaints" />
          <Kpi l="Avg Satisfaction Score" v={f1(S.score)} s="scale 1–5" />
          <Kpi l="Avg Response Time" v={f1(S.rt) + " d"} s="Response_Time_Days" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(["Resolved", "Closed", "Pending", "Escalated"] as const).map((s) => (
            <div key={s} className="panel fade-up flex items-center justify-between px-4 py-3">
              <div><div className="eyebrow">{s}</div><div className="text-[11px] text-muted-foreground">Status = {s}</div></div>
              <div className="font-display text-2xl tabular-nums">{cnt(s)}</div>
            </div>
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Card t="Complaints per Month"><H><BarChart data={mo}>{grid}<XAxis dataKey="k" {...ax} /><YAxis {...ax} /><Tooltip {...tip} /><Bar dataKey="n" fill="var(--chart-1)" radius={[4, 4, 0, 0]} /></BarChart></H></Card>
          <Card t="Satisfied % per Month"><H><LineChart data={mo}>{grid}<XAxis dataKey="k" {...ax} /><YAxis domain={[0, 100]} {...ax} /><Tooltip {...tip} /><Line dataKey="sat" stroke="var(--chart-2)" strokeWidth={2.5} dot={{ r: 3, fill: "var(--chart-2)" }} /></LineChart></H></Card>
          <Card t="Complaints by Type"><H><BarChart data={grp(rows, (r) => r.type)} layout="vertical"><XAxis type="number" {...ax} /><YAxis type="category" dataKey="k" width={110} {...ax} /><Tooltip {...tip} /><Bar dataKey="n" fill="var(--chart-3)" radius={[0, 4, 4, 0]} /></BarChart></H></Card>
          <Card t="Complaints by Status"><H><BarChart data={grp(rows, (r) => r.status)}>{grid}<XAxis dataKey="k" {...ax} /><YAxis {...ax} /><Tooltip {...tip} /><Bar dataKey="n" fill="var(--chart-4)" radius={[4, 4, 0, 0]} /></BarChart></H></Card>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
        <Card t="Key findings" className="bg-secondary">
          <p className="eyebrow -mt-3 mb-4">computed from the data</p>
          <ol className="grid gap-3 ">
            {insights(rows).map((s, i) => (
              <li key={i} className="flex gap-3 text-sm"><span className="font-mono text-xs text-accent-foreground"><span className="rounded bg-accent px-1.5 py-0.5">{String(i + 1).padStart(2, "0")}</span></span><span>{s}</span></li>
            ))}
          </ol>
        </Card>
          <TrendSummary rows={rows} filters={active.map(([k, v]) => `${FIELDS.find((f) => f[0] === k)?.[1]}: ${v}`).join(", ")} />
        </div>
      </div>
    );
    if (page === 1) return (
      <div className="grid gap-3 xl:grid-cols-2">
        <Table title="By Complaint Type" rows={grp(rows, (r) => r.type)} />
        <Table title="By Channel" rows={grp(rows, (r) => r.ch)} />
        <Table title="By Region" rows={grp(rows, (r) => r.reg)} />
        <Table title="By Product Category" rows={grp(rows, (r) => r.prod)} />
        <Table title="By Agent" rows={grp(rows, (r) => r.agent)} />
        <Table title="By Quarter" rows={grp(rows, (r) => r.q).sort((a, b) => (a.k < b.k ? -1 : 1))} />
      </div>
    );
    return (
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          <Kpi tone="accent" l="Correlation: response time vs score" v={f1(corr(rows))} s="Pearson r; negative = slower, lower score" />
          <Kpi l="Low-efficiency share" v={f1((rows.filter((r) => r.eff === "Low").length / Math.max(1, rows.length)) * 100) + "%"} s="Response_Efficiency = Low" />
          <Kpi l="Escalated satisfied" v={f1(stat(rows.filter((r) => r.status === "Escalated")).sat) + "%"} s="Status = Escalated" />
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Card t="Satisfied % by Response Efficiency"><H><BarChart data={grp(rows, (r) => r.eff)}>{grid}<XAxis dataKey="k" {...ax} /><YAxis domain={[0, 100]} {...ax} /><Tooltip {...tip} /><Bar dataKey="sat" fill="var(--chart-1)" radius={[4, 4, 0, 0]} /></BarChart></H></Card>
          <Card t="Satisfied % by Status"><H><BarChart data={grp(rows, (r) => r.status)}>{grid}<XAxis dataKey="k" {...ax} /><YAxis domain={[0, 100]} {...ax} /><Tooltip {...tip} /><Bar dataKey="sat" fill="var(--chart-3)" radius={[4, 4, 0, 0]} /></BarChart></H></Card>
          <Card t="Avg Satisfaction Score by Response Time"><p className="eyebrow -mt-3 mb-3">days · (cases)</p><H><BarChart data={bk}>{grid}<XAxis dataKey="k" {...ax} /><YAxis domain={[0, 5]} {...ax} /><Tooltip {...tip} /><Bar dataKey="score" fill="var(--chart-2)" radius={[4, 4, 0, 0]} label={{ position: "top", fill: "var(--foreground)", fontSize: 11, formatter: (v: any) => Number(v).toFixed(1) }} /></BarChart></H></Card>
          <Card t="Satisfaction Score Distribution"><H><BarChart data={[1, 2, 3, 4, 5].map((s) => ({ k: String(s), n: rows.filter((r) => r.score === s).length }))}>{grid}<XAxis dataKey="k" {...ax} /><YAxis {...ax} /><Tooltip {...tip} /><Bar dataKey="n" fill="var(--chart-4)" radius={[4, 4, 0, 0]} /></BarChart></H></Card>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar p-5 text-sidebar-foreground md:flex">
        <div className="mb-10">
          <div className="font-mono text-[10px] tracking-[0.2em] text-sidebar-primary">CRM · RETENTION</div>
          <div className="mt-1 font-display text-2xl leading-tight text-sidebar-accent-foreground">Complaint<br />Intelligence</div>
        </div>
        <nav className="space-y-1">
          {NAV.map(([n, I], i) => (
            <button key={n} onClick={() => setPage(i)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${page === i ? "bg-sidebar-primary text-sidebar-primary-foreground" : "hover:bg-sidebar-accent"}`}>
              <I size={16} />{n}
            </button>
          ))}
        </nav>
        <div className="mt-auto rounded-lg border border-sidebar-border p-3 text-xs">
          <div className="font-mono text-[10px] tracking-widest text-sidebar-primary">DATASET</div>
          <div className="mt-1">{all.length} records loaded</div>
          {active.length > 0 && <div className="opacity-70">{rows.length} after filters</div>}
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-5 md:p-8">
        <nav className="mb-4 flex gap-1 overflow-x-auto md:hidden">
          {NAV.map(([n], i) => <button key={n} onClick={() => setPage(i)} className={`field whitespace-nowrap ${page === i ? "bg-primary text-primary-foreground" : ""}`}>{n}</button>)}
        </nav>
        <header className="mb-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="mr-auto">
              <div className="eyebrow">{String(page + 1).padStart(2, "0")} / {String(NAV.length).padStart(2, "0")}</div>
              <h1 className="font-display text-4xl text-foreground">{NAV[page]![0]}</h1>
            </div>
            {page < 3 && all.length > 0 && (
              <button className="field inline-flex items-center gap-1.5" onClick={() => setShowF(!showF)}>
                <SlidersHorizontal size={13} />Filters{active.length > 0 && <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-foreground">{active.length}</span>}
              </button>
            )}
            {all.length > 0 && (
              <button className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm text-primary-foreground transition hover:opacity-90" onClick={() => download("filtered_complaints.csv", rows)}>
                <Download size={13} />Export
              </button>
            )}
          </div>
          {page < 3 && all.length > 0 && (showF || active.length > 0) && (
            <div className="panel mt-4 flex flex-wrap items-center gap-2 p-3">
              {FIELDS.map(([k, l]) => (
                <select key={k} className={`field ${filt[k] ? "border-primary bg-secondary" : ""}`} value={filt[k] || ""} onChange={(e) => setFilt({ ...filt, [k]: e.target.value })}>
                  <option value="">All {l}</option>
                  {opts(k).map((o) => <option key={o}>{o}</option>)}
                </select>
              ))}
              {active.length > 0 && <button className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => setFilt({})}><X size={12} />Clear</button>}
            </div>
          )}
        </header>
        {body()}
      </main>
    </div>
  );
}
