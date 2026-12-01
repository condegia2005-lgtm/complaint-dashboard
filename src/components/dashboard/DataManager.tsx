import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  FileCheck2,
  FileSpreadsheet,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import type { Row } from "@/lib/analytics";
import { FIELD_DEFS, type DataProfile, type Mapping, type PendingImport } from "@/lib/data-intake";
import { Badge, Card } from "@/components/dashboard/ui";

type Quality = { used: number; dup: number; badDate: number; badNum: number };

type Props = {
  sourceName: string;
  currentRows: Row[];
  currentProfile: DataProfile | null;
  currentMapping: Mapping;
  quality: Quality | null;
  pending: PendingImport | null;
  processing: boolean;
  error: string;
  onFile: (file: File) => void;
  onPending: (pending: PendingImport) => void;
  onConfirm: () => void;
  onCancel: () => void;
  onSample: () => void;
};

function PreviewTable({ rows, columns }: { rows: Row[]; columns: string[] }) {
  if (!rows.length || !columns.length)
    return (
      <p className="text-sm text-muted-foreground">No tabular rows were found in this file.</p>
    );
  return (
    <div className="scrollbar-thin max-h-96 overflow-auto rounded-lg border border-border/70">
      <table className="w-full border-collapse text-xs">
        <thead className="sticky top-0 z-10 bg-popover text-left">
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                className="whitespace-nowrap border-b border-border p-3 font-mono text-[10px] font-medium text-primary"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 10).map((row, index) => (
            <tr key={index} className="transition-colors hover:bg-muted/25">
              {columns.map((column) => (
                <td
                  key={column}
                  className="whitespace-nowrap border-b border-border/50 p-3 font-mono text-muted-foreground"
                >
                  {String(row[column] ?? "") || "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProfileStats({ profile, quality }: { profile: DataProfile; quality?: Quality | null }) {
  const stats = [
    ["Rows", profile.totalRows],
    ["Columns", profile.totalColumns],
    ["Duplicate rows", profile.duplicateRows],
    ["Missing cells", profile.missingCells],
    ...(quality
      ? ([
          ["Invalid dates", quality.badDate],
          ["Invalid numbers", quality.badNum],
        ] as [string, number][])
      : []),
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {stats.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-border/70 bg-background/35 p-3">
          <div className="eyebrow">{label}</div>
          <div className="mt-2 font-display text-2xl font-semibold tabular-nums">{value}</div>
        </div>
      ))}
    </div>
  );
}

function ColumnProfiles({ profile }: { profile: DataProfile }) {
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="eyebrow text-left">
          <tr>
            <th className="pb-3 font-normal">Source column</th>
            <th className="pb-3 font-normal">Detected type</th>
            <th className="pb-3 font-normal">Unique</th>
            <th className="pb-3 font-normal">Missing</th>
            <th className="pb-3 font-normal">Sample values</th>
          </tr>
        </thead>
        <tbody>
          {profile.columns.map((column) => (
            <tr key={column.name} className="border-t border-border/60">
              <td className="py-3 pr-4 font-medium">{column.name}</td>
              <td className="py-3 pr-4">
                <Badge
                  tone={
                    column.type === "number" ? "cyan" : column.type === "date" ? "purple" : "muted"
                  }
                >
                  {column.type}
                </Badge>
              </td>
              <td className="py-3 pr-4 font-mono text-xs">{column.unique}</td>
              <td
                className={`py-3 pr-4 font-mono text-xs ${column.missing ? "text-warning" : "text-muted-foreground"}`}
              >
                {column.missing} · {column.missingPct.toFixed(1)}%
              </td>
              <td
                className="max-w-64 truncate py-3 text-xs text-muted-foreground"
                title={column.samples.join(", ")}
              >
                {column.samples.join(", ") || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DataManager(props: Props) {
  const {
    sourceName,
    currentRows,
    currentProfile,
    currentMapping,
    quality,
    pending,
    processing,
    error,
    onFile,
    onPending,
    onConfirm,
    onCancel,
    onSample,
  } = props;
  const [dragging, setDragging] = useState(false);
  const inputId = useId();
  const reviewRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pending) reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [pending?.name, pending?.rows]);
  const profile = pending?.profile ?? currentProfile;
  const mappedFields = pending
    ? FIELD_DEFS.filter((field) => field.key !== "id" && Boolean(pending.mapping[field.key]))
    : [];
  const duplicateAssignments = pending
    ? Object.values(pending.mapping).filter(
        (column, index, values) => column && values.indexOf(column) !== index,
      )
    : [];

  return (
    <div className="space-y-4">
      <Card
        title="Import workspace"
        description="CSV and Excel are profiled locally before anything replaces the active dataset."
      >
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files[0];
            if (file) onFile(file);
          }}
          className={`relative rounded-xl border border-dashed p-7 text-center transition-all ${dragging ? "border-primary bg-primary/10" : "border-border bg-background/30 hover:border-primary/50 hover:bg-primary/5"}`}
        >
          <input
            id={inputId}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onFile(file);
              event.target.value = "";
            }}
          />
          {processing ? (
            <LoaderCircle className="mx-auto animate-spin text-primary" size={30} />
          ) : (
            <UploadCloud className="mx-auto text-primary" size={30} />
          )}
          <p className="mt-3 font-display text-base font-semibold">
            {processing ? "Reading and profiling your file…" : "Drop a CSV or Excel file here"}
          </p>
          <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-muted-foreground">
            100, 500, 1,000 or more rows are supported. Headers can differ; you will confirm the
            mapping before import.
          </p>
          <label htmlFor={inputId} className="btn-secondary mt-4 cursor-pointer">
            <FileSpreadsheet size={14} />
            Choose file
          </label>
        </div>
        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        )}
      </Card>

      {pending ? (
        <div ref={reviewRef} className="space-y-4 scroll-mt-24">
          <Card
            title={`Review import · ${pending.name}`}
            description="Nothing has changed yet. Review quality, map fields, then confirm or cancel."
            action={<Badge tone="warning">Awaiting confirmation</Badge>}
          >
            <ProfileStats profile={pending.profile} />
            <div className="mt-4 space-y-2 text-xs">
              {pending.profile.totalRows === 0 && (
                <p className="text-destructive">
                  This file has no data rows. Choose a file with a header and at least one record.
                </p>
              )}
              {pending.profile.duplicateRows > 0 && (
                <p className="text-warning">
                  {pending.profile.duplicateRows} exact duplicate rows detected. Records with
                  duplicate mapped IDs will also be flagged on import.
                </p>
              )}
              {mappedFields.length === 0 && (
                <p className="text-destructive">
                  Map at least one analytical field besides Complaint ID before confirming.
                </p>
              )}
              {duplicateAssignments.length > 0 && (
                <p className="text-warning">
                  A source column is assigned more than once:{" "}
                  {[...new Set(duplicateAssignments)].join(", ")}. Check whether this is
                  intentional.
                </p>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                className="btn-primary"
                disabled={!pending.rows.length || mappedFields.length === 0}
                onClick={onConfirm}
              >
                Confirm import & analyze
                <ArrowRight size={14} />
              </button>
              <button className="btn-secondary" onClick={onCancel}>
                <X size={14} />
                Cancel
              </button>
            </div>
          </Card>

          <Card
            title="Column mapping"
            description="Automatic suggestions are editable. Leave a field unmapped to hide only its related analytics."
          >
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {FIELD_DEFS.map((field) => (
                <label
                  key={field.key}
                  className="rounded-xl border border-border/70 bg-background/30 p-3"
                >
                  <span className="mb-2 flex items-center justify-between gap-2 text-xs font-medium">
                    {field.label}
                    {pending.mapping[field.key] ? (
                      <Check size={13} className="text-success" />
                    ) : (
                      <span className="text-[10px] text-muted-foreground">Optional</span>
                    )}
                  </span>
                  <select
                    className="field w-full"
                    value={pending.mapping[field.key]}
                    onChange={(event) =>
                      onPending({
                        ...pending,
                        mapping: { ...pending.mapping, [field.key]: event.target.value },
                      })
                    }
                    aria-label={`Map ${field.label}`}
                  >
                    <option value="">Not imported</option>
                    {pending.profile.columns.map((column) => (
                      <option key={column.name} value={column.name}>
                        {column.name} · {column.type}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border/70 pt-4">
              <button
                className="btn-primary"
                disabled={!pending.rows.length || mappedFields.length === 0}
                onClick={onConfirm}
              >
                Confirm import
                <ArrowRight size={14} />
              </button>
              <button className="btn-secondary" onClick={onCancel}>
                <X size={14} />
                Cancel
              </button>
              <span className="text-xs text-muted-foreground">
                {mappedFields.length} analytical fields mapped
              </span>
            </div>
          </Card>

          <Card
            title="Source data profile"
            description="Detected from actual cell values, not only from headers."
          >
            <ColumnProfiles profile={pending.profile} />
          </Card>
          <Card title="Preview · first 10 rows">
            <PreviewTable
              rows={pending.rows}
              columns={pending.profile.columns.map((column) => column.name)}
            />
          </Card>
        </div>
      ) : currentProfile ? (
        <>
          <Card
            title="Active dataset"
            description={sourceName}
            action={
              <Badge tone="success">
                <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-success" />
                Live
              </Badge>
            }
          >
            <ProfileStats profile={currentProfile} quality={quality} />
            {quality && (
              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                {quality.used} records power the dashboard. {quality.dup} duplicate records were
                excluded; invalid values remain visible in quality checks without breaking unrelated
                analytics.
              </p>
            )}
          </Card>
          <Card
            title="Active field mapping"
            description="These mappings drive every KPI, chart, filter, export and AI summary."
          >
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {FIELD_DEFS.map((field) => (
                <div
                  key={field.key}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/25 px-3 py-2.5 text-xs"
                >
                  <span className="text-muted-foreground">{field.label}</span>
                  <span
                    className={
                      currentMapping[field.key] ? "font-mono text-primary" : "text-muted-foreground"
                    }
                  >
                    {currentMapping[field.key] || "Not mapped"}
                  </span>
                </div>
              ))}
            </div>
          </Card>
          <Card title="Source data profile">
            <ColumnProfiles profile={currentProfile} />
          </Card>
          <Card title="Preview · first 10 rows">
            <PreviewTable
              rows={currentRows}
              columns={currentProfile.columns.map((column) => column.name)}
            />
          </Card>
        </>
      ) : (
        <Card
          title="No active dataset"
          description="Every analytics module stays empty until a file is confirmed here."
        >
          <p className="text-sm text-muted-foreground">
            Upload a CSV or Excel file above, check the automatic column mapping, then confirm the
            import. Nothing is calculated or displayed before that.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label htmlFor={inputId} className="btn-primary cursor-pointer">
              <FileSpreadsheet size={14} />
              Choose file
            </label>
            <button className="btn-secondary" onClick={onSample} disabled={processing}>
              <Sparkles size={14} />
              Use the bundled 500-row sample
            </button>
          </div>
        </Card>
      )}
      {pending && currentProfile && (
        <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <RotateCcw size={12} />
          Cancel keeps {sourceName} and every current dashboard view unchanged.
        </p>
      )}
      {profile && !pending && (
        <div className="flex items-center justify-center gap-2 text-[11px] text-muted-foreground">
          <FileCheck2 size={13} className="text-success" />
          Data quality checks complete
        </div>
      )}
    </div>
  );
}
