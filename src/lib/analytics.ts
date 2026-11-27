import Papa from "papaparse";
import * as XLSX from "xlsx";

export type Row = Record<string, unknown>;
export type R = {
  id: string;
  date: string;
  m: string;
  q: string;
  type: string;
  ch: string;
  reg: string;
  prod: string;
  agent: string;
  status: string;
  rt: number;
  score: number;
  sat: boolean | null;
  eff: string;
};

export const REQ = [
  "Complaint_ID",
  "Date",
  "Complaint_Type",
  "Channel",
  "Region",
  "Product_Category",
  "Agent_Assigned",
  "Status",
  "Response_Time_Days",
  "Satisfaction_Score",
  "Customer_Satisfied",
  "Response_Efficiency",
];

export async function load(f: File | string): Promise<Row[]> {
  if (typeof f === "string" || /\.csv$/i.test(f.name)) {
    const text = typeof f === "string" ? await (await fetch(f)).text() : await f.text();
    return Papa.parse<Row>(text, { header: true, skipEmptyLines: true, dynamicTyping: true }).data;
  }
  const workbook = XLSX.read(await f.arrayBuffer(), { cellDates: true });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) throw new Error("The workbook does not contain a worksheet.");
  const sheet = workbook.Sheets[firstSheet];
  if (!sheet) throw new Error("The first worksheet could not be read.");
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false });
  let headerRow = 0;
  let best = -1;
  grid.slice(0, 20).forEach((cells, index) => {
    const textCells = (cells ?? []).filter((c) => typeof c === "string" && c.trim()).length;
    if (textCells > best) {
      best = textCells;
      headerRow = index;
    }
  });
  return XLSX.utils.sheet_to_json<Row>(sheet, { range: headerRow, defval: "" });
}

export const monthKey = (value: unknown): string => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? ""
      : `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
  }
  if (typeof value === "string" && /^\d{4}-\d{2}/.test(value.trim())) {
    const month = Number(value.trim().slice(5, 7));
    return month >= 1 && month <= 12 ? value.trim().slice(0, 7) : "";
  }
  const parts = String(value ?? "").split("/");
  if (parts.length === 3) {
    const month = Number(parts[0]);
    const year = Number(parts[2]);
    if (month >= 1 && month <= 12 && Number.isFinite(year)) {
      return `${parts[2]}-${String(parts[0]).padStart(2, "0")}`;
    }
    return "";
  }
  if (typeof value !== "string" && typeof value !== "number") return "";
  const date = new Date(value);
  return Number.isNaN(+date) ? "" : monthKey(date);
};

// Legacy parser retained for the original schema. New imports use parseFlexibleRows,
// which accepts user-defined source headers and partial mappings.
export function parseRows(rows: Row[]) {
  const cols = Object.keys(rows[0] || {});
  const missingCols = REQ.filter((c) => !cols.includes(c));
  if (missingCols.length) return { data: [] as R[], missingCols, q: null, cols };
  const miss: Record<string, number> = {};
  cols.forEach((c) => {
    miss[c] = rows.filter((r) => r[c] == null || r[c] === "").length;
  });
  const ids = new Set<string>();
  let dup = 0;
  let badDate = 0;
  let badNum = 0;
  const data: R[] = [];
  for (const r of rows) {
    const id = String(r["Complaint_ID"]);
    if (ids.has(id)) {
      dup++;
      continue;
    }
    ids.add(id);
    const m = monthKey(r["Date"]);
    if (!m) {
      badDate++;
      continue;
    }
    const rt = Number(r["Response_Time_Days"]);
    const score = Number(r["Satisfaction_Score"]);
    if (Number.isNaN(rt) || Number.isNaN(score)) {
      badNum++;
      continue;
    }
    data.push({
      id,
      date: String(r["Date"]),
      m,
      q: `Q${Math.ceil(Number(m.slice(5)) / 3)}`,
      type: String(r["Complaint_Type"] ?? ""),
      ch: String(r["Channel"] ?? ""),
      reg: String(r["Region"] ?? ""),
      prod: String(r["Product_Category"] ?? ""),
      agent: String(r["Agent_Assigned"] ?? ""),
      status: String(r["Status"] ?? ""),
      rt,
      score,
      sat: r["Customer_Satisfied"] === "Yes",
      eff: String(r["Response_Efficiency"] ?? ""),
    });
  }
  return {
    data,
    missingCols,
    q: { total: rows.length, used: data.length, dup, badDate, badNum, miss },
    cols,
  };
}

const avg = (values: number[]) => {
  const valid = values.filter(Number.isFinite);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : NaN;
};

export const stat = (rows: R[]) => {
  const satisfactionRows = rows.filter((row) => typeof row.sat === "boolean");
  return {
    n: rows.length,
    sat: satisfactionRows.length
      ? (satisfactionRows.filter((row) => row.sat).length / satisfactionRows.length) * 100
      : NaN,
    score: avg(rows.map((row) => row.score)),
    rt: avg(rows.map((row) => row.rt)),
  };
};

export function grp(rows: R[], field: (row: R) => string) {
  const groups = new Map<string, R[]>();
  rows.forEach((row) => {
    const key = field(row) || "(missing)";
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  });
  return [...groups].map(([k, values]) => ({ k, ...stat(values) })).sort((a, b) => b.n - a.n);
}

export function corr(rows: R[]) {
  const pairs = rows.filter((row) => Number.isFinite(row.rt) && Number.isFinite(row.score));
  if (pairs.length < 2) return NaN;
  const x = pairs.map((row) => row.rt);
  const y = pairs.map((row) => row.score);
  const mx = avg(x);
  const my = avg(y);
  let sum = 0;
  let xx = 0;
  let yy = 0;
  x.forEach((value, index) => {
    sum += (value - mx) * ((y[index] ?? 0) - my);
    xx += (value - mx) ** 2;
    yy += ((y[index] ?? 0) - my) ** 2;
  });
  const denominator = Math.sqrt(xx * yy);
  return denominator ? sum / denominator : NaN;
}

export function insights(rows: R[]) {
  if (!rows.length) return [];
  const output: string[] = [];
  const f = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : "N/A");
  const by = (groups: ReturnType<typeof grp>, key: "n" | "sat" | "rt") => ({
    hi: groups.reduce((previous, current) => (current[key] > previous[key] ? current : previous)),
    lo: groups.reduce((previous, current) => (current[key] < previous[key] ? current : previous)),
  });

  const months = grp(
    rows.filter((row) => row.m),
    (row) => row.m,
  ).sort((a, b) => (a.k < b.k ? -1 : 1));
  if (months.length) {
    const volume = by(months, "n");
    output.push(
      `Most complaints: ${volume.hi.k} (${volume.hi.n}); fewest: ${volume.lo.k} (${volume.lo.n}).`,
    );
    const satisfaction = months.filter((month) => Number.isFinite(month.sat));
    if (satisfaction.length) {
      const range = by(satisfaction, "sat");
      output.push(
        `Satisfaction by month ranges from ${f(range.lo.sat)}% (${range.lo.k}) to ${f(range.hi.sat)}% (${range.hi.k}).`,
      );
    }
  }

  const types = grp(
    rows.filter((row) => row.type),
    (row) => row.type,
  ).filter((group) => Number.isFinite(group.sat));
  if (types.length) {
    const range = by(types, "sat");
    output.push(
      `Lowest-satisfaction complaint type: ${range.lo.k} (${f(range.lo.sat)}%, ${range.lo.n} cases); highest: ${range.hi.k} (${f(range.hi.sat)}%).`,
    );
  }

  const escalated = rows.filter((row) => row.status === "Escalated");
  if (escalated.length) {
    output.push(
      `Escalated cases: ${escalated.length}, satisfied ${f(stat(escalated).sat)}%, avg response ${f(stat(escalated).rt)} days.`,
    );
  }
  const lowEfficiency = rows.filter((row) => row.eff === "Low");
  if (lowEfficiency.length) {
    output.push(
      `Low response-efficiency cases: ${lowEfficiency.length} (${f((lowEfficiency.length / rows.length) * 100)}%), satisfied ${f(stat(lowEfficiency).sat)}%.`,
    );
  }
  if (rows.some((row) => Number.isFinite(row.rt) && Number.isFinite(row.score))) {
    output.push(
      `Correlation between response time and satisfaction score: ${f(corr(rows))} (negative = slower response, lower score).`,
    );
  }
  const regions = grp(
    rows.filter((row) => row.reg),
    (row) => row.reg,
  ).filter((group) => Number.isFinite(group.sat));
  if (regions.length) {
    const range = by(regions, "sat");
    output.push(
      `Region satisfaction: highest ${range.hi.k} (${f(range.hi.sat)}%), lowest ${range.lo.k} (${f(range.lo.sat)}%).`,
    );
  }
  if (!output.length)
    output.push(
      `${rows.length} valid records are ready. Map more fields to unlock deeper findings.`,
    );
  return output;
}

export function download(name: string, rows: object[]) {
  const anchor = document.createElement("a");
  const url = URL.createObjectURL(new Blob([Papa.unparse(rows)], { type: "text/csv" }));
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}
