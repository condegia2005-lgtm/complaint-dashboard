import { monthKey, type R, type Row } from "@/lib/analytics";

export const FIELD_DEFS = [
  {
    key: "id",
    label: "Complaint ID",
    aliases: ["complaintid", "id", "caseid", "ticketid", "makhiunai"],
  },
  {
    key: "date",
    label: "Complaint date",
    aliases: ["date", "complaintdate", "createdat", "ngay", "ngaykhieunai"],
  },
  {
    key: "type",
    label: "Complaint type",
    aliases: ["complainttype", "category", "issuetype", "loaikhieunai"],
  },
  { key: "ch", label: "Channel", aliases: ["channel", "contactchannel", "source", "kenh"] },
  { key: "reg", label: "Region", aliases: ["region", "area", "location", "khuvuc"] },
  {
    key: "prod",
    label: "Product category",
    aliases: ["productcategory", "product", "productline", "sanpham"],
  },
  {
    key: "agent",
    label: "Assigned agent",
    aliases: ["agentassigned", "agent", "owner", "assignee", "nhanvien"],
  },
  {
    key: "status",
    label: "Status",
    aliases: ["status", "casestatus", "resolutionstatus", "trangthai"],
  },
  {
    key: "rt",
    label: "Response time (days)",
    aliases: ["responsetimedays", "responsetime", "resolutiondays", "thoigianphanhoi"],
  },
  {
    key: "score",
    label: "Satisfaction score",
    aliases: ["satisfactionscore", "csat", "rating", "diemhailong"],
  },
  {
    key: "sat",
    label: "Customer satisfied",
    aliases: ["customersatisfied", "satisfied", "issatisfied", "hailong"],
  },
  {
    key: "eff",
    label: "Response efficiency",
    aliases: ["responseefficiency", "efficiency", "hieusuatphanhoi"],
  },
  { key: "q", label: "Quarter", aliases: ["quarter", "fiscalquarter", "quy"] },
] as const;

export type FieldKey = (typeof FIELD_DEFS)[number]["key"];
export type Mapping = Record<FieldKey, string>;
export type ColumnType = "text" | "number" | "date" | "boolean" | "empty";
export type ColumnProfile = {
  name: string;
  type: ColumnType;
  missing: number;
  missingPct: number;
  unique: number;
  samples: string[];
};
export type DataProfile = {
  totalRows: number;
  totalColumns: number;
  duplicateRows: number;
  missingCells: number;
  columns: ColumnProfile[];
};
export type PendingImport = { name: string; rows: Row[]; profile: DataProfile; mapping: Mapping };

export function emptyMapping(): Mapping {
  return {
    id: "",
    date: "",
    type: "",
    ch: "",
    reg: "",
    prod: "",
    agent: "",
    status: "",
    rt: "",
    score: "",
    sat: "",
    eff: "",
    q: "",
  };
}

export const normalizeHeader = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const isMissing = (value: unknown) =>
  value == null || (typeof value === "string" && value.trim() === "");
const isBoolean = (value: unknown) => {
  if (typeof value === "boolean") return true;
  return ["yes", "no", "true", "false", "co", "khong"].includes(normalizeHeader(String(value)));
};

function detectType(values: unknown[]): ColumnType {
  const present = values.filter((value) => !isMissing(value));
  if (!present.length) return "empty";
  if (present.every(isBoolean)) return "boolean";
  if (
    present.every(
      (value) =>
        typeof value === "number" ||
        (typeof value === "string" && Number.isFinite(Number(value.trim()))),
    )
  ) {
    return "number";
  }
  if (
    present.every(
      (value) =>
        value instanceof Date ||
        (typeof value === "string" &&
          (value.includes("/") || value.includes("-")) &&
          Boolean(monthKey(value))),
    )
  ) {
    return "date";
  }
  return "text";
}

export function profileRows(rows: Row[]): DataProfile {
  const columns: string[] = [];
  const seenColumns = new Set<string>();
  rows.forEach((row) => {
    Object.keys(row).forEach((column) => {
      if (!seenColumns.has(column)) {
        seenColumns.add(column);
        columns.push(column);
      }
    });
  });
  let duplicateRows = 0;
  let missingCells = 0;
  const seenRows = new Set<string>();
  const profiles = columns.map((name) => {
    const values = rows.map((row) => row[name]);
    const missing = values.filter(isMissing).length;
    missingCells += missing;
    return {
      name,
      type: detectType(values),
      missing,
      missingPct: rows.length ? (missing / rows.length) * 100 : 0,
      unique: new Set(values.filter((value) => !isMissing(value)).map((value) => String(value)))
        .size,
      samples: values
        .filter((value) => !isMissing(value))
        .slice(0, 3)
        .map((value) => String(value)),
    };
  });
  rows.forEach((row) => {
    const signature = JSON.stringify(columns.map((column) => row[column] ?? null));
    if (seenRows.has(signature)) duplicateRows++;
    else seenRows.add(signature);
  });
  return {
    totalRows: rows.length,
    totalColumns: columns.length,
    duplicateRows,
    missingCells,
    columns: profiles,
  };
}

export function suggestMapping(columns: string[]): Mapping {
  const mapping = emptyMapping();
  const candidates = FIELD_DEFS.flatMap((field) => {
    const aliases = field.aliases.map(normalizeHeader);
    return columns.map((column) => {
      const header = normalizeHeader(column);
      const exact = aliases.includes(header);
      const partial = aliases.some(
        (alias) => alias.length > 2 && (header.includes(alias) || alias.includes(header)),
      );
      return { key: field.key, column, score: exact ? 100 : partial ? 60 : 0 };
    });
  })
    .filter((candidate) => candidate.score > 0)
    .sort((a, b) => b.score - a.score);
  const used = new Set<string>();
  candidates.forEach((candidate) => {
    if (!mapping[candidate.key] && !used.has(candidate.column)) {
      mapping[candidate.key] = candidate.column;
      used.add(candidate.column);
    }
  });
  return mapping;
}

function satisfaction(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (isMissing(value)) return null;
  const normalized = normalizeHeader(String(value));
  if (["yes", "true", "1", "satisfied", "co", "hailong"].includes(normalized)) return true;
  if (["no", "false", "0", "unsatisfied", "khong", "khonghailong"].includes(normalized))
    return false;
  return null;
}

export function parseFlexibleRows(rows: Row[], mapping: Mapping) {
  const columns: string[] = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const miss: Record<string, number> = {};
  columns.forEach((column) => {
    miss[column] = rows.filter((row) => isMissing(row[column])).length;
  });
  const ids = new Set<string>();
  const signatures = new Set<string>();
  let dup = 0;
  let badDate = 0;
  let badNum = 0;
  const data: R[] = [];
  const value = (row: Row, key: FieldKey) => {
    const column = mapping[key];
    return column ? row[column] : undefined;
  };
  const numberValue = (input: unknown) => {
    if (isMissing(input)) return NaN;
    const number = Number(input);
    if (!Number.isFinite(number)) {
      badNum++;
      return NaN;
    }
    return number;
  };

  rows.forEach((row, index) => {
    const rawId = String(value(row, "id") ?? "").trim();
    if (mapping.id && rawId) {
      if (ids.has(rawId)) {
        dup++;
        return;
      }
      ids.add(rawId);
    } else {
      const signature = JSON.stringify(columns.map((column) => row[column] ?? null));
      if (signatures.has(signature)) {
        dup++;
        return;
      }
      signatures.add(signature);
    }
    const rawDate = value(row, "date");
    const m = isMissing(rawDate) ? "" : monthKey(rawDate);
    if (!isMissing(rawDate) && !m) badDate++;
    const sourceQuarter = String(value(row, "q") ?? "")
      .trim()
      .toUpperCase();
    data.push({
      id: rawId || `ROW-${String(index + 1).padStart(5, "0")}`,
      date: isMissing(rawDate) ? "" : String(rawDate),
      m,
      q: sourceQuarter || (m ? `Q${Math.ceil(Number(m.slice(5)) / 3)}` : ""),
      type: String(value(row, "type") ?? "").trim(),
      ch: String(value(row, "ch") ?? "").trim(),
      reg: String(value(row, "reg") ?? "").trim(),
      prod: String(value(row, "prod") ?? "").trim(),
      agent: String(value(row, "agent") ?? "").trim(),
      status: String(value(row, "status") ?? "").trim(),
      rt: numberValue(value(row, "rt")),
      score: numberValue(value(row, "score")),
      sat: satisfaction(value(row, "sat")),
      eff: String(value(row, "eff") ?? "").trim(),
    });
  });
  return {
    data,
    available: FIELD_DEFS.filter((field) => Boolean(mapping[field.key])).map((field) => field.key),
    q: { total: rows.length, used: data.length, dup, badDate, badNum, miss },
    cols: columns,
  };
}
