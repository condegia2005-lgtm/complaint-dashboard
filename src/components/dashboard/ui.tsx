import type { ReactElement, ReactNode } from "react";
import { DatabaseZap, type LucideIcon } from "lucide-react";
import { ResponsiveContainer } from "recharts";
import { grp } from "@/lib/analytics";
import { f1 } from "@/lib/summary";

export function Card({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title?: string;
  description?: string | undefined;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel panel-hover fade-up p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-start gap-3">
          <div className="mr-auto">
            {title && (
              <h3 className="font-display text-base font-semibold tracking-tight text-foreground">
                {title}
              </h3>
            )}
            {description && (
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Kpi({
  label,
  value,
  sub,
  icon: Icon,
  tone = "cyan",
}: {
  label: string;
  value: ReactNode;
  sub: string;
  icon: LucideIcon;
  tone?: "cyan" | "purple" | "success" | "warning";
}) {
  const tones = {
    cyan: "bg-primary/10 text-primary",
    purple: "bg-secondary/15 text-secondary",
    success: "bg-success/10 text-success",
    warning: "bg-warning/10 text-warning",
  };
  return (
    <div className="panel panel-hover fade-up relative overflow-hidden p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="eyebrow leading-relaxed">{label}</div>
        <span className={`rounded-lg p-2 ${tones[tone]}`}>
          <Icon size={16} />
        </span>
      </div>
      <div className="mt-3 font-display text-3xl font-semibold tabular-nums tracking-tight">
        {value}
      </div>
      <div className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{sub}</div>
    </div>
  );
}

export const H = ({ children, h = 260 }: { children: ReactElement; h?: number }) => (
  <div style={{ height: h }} className="w-full">
    <ResponsiveContainer width="100%" height="100%">
      {children}
    </ResponsiveContainer>
  </div>
);

export function DataNeeded({ fields, compact = false }: { fields: string; compact?: boolean }) {
  return (
    <div
      className={`flex items-center gap-3 rounded-xl border border-dashed border-border bg-background/30 ${compact ? "p-3" : "min-h-40 p-5"}`}
    >
      <span className="rounded-lg bg-muted p-2 text-muted-foreground">
        <DatabaseZap size={17} />
      </span>
      <div>
        <p className="text-sm font-medium">Data not available</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Map {fields} in Data Management to enable this view.
        </p>
      </div>
    </div>
  );
}

export function GroupTable({
  title,
  rows,
  description,
}: {
  title: string;
  rows: ReturnType<typeof grp>;
  description?: string;
}) {
  return (
    <Card title={title} description={description}>
      {rows.length ? (
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="eyebrow text-left">
              <tr>
                <th className="pb-3 font-normal">Group</th>
                <th className="font-normal">Cases</th>
                <th className="w-1/3 font-normal">Satisfied</th>
                <th className="font-normal">Score</th>
                <th className="font-normal">Response</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.k}
                  className="border-t border-border/70 transition-colors hover:bg-muted/25"
                >
                  <td className="max-w-40 truncate py-3 pr-3 font-medium" title={row.k}>
                    {row.k}
                  </td>
                  <td className="font-mono text-xs">{row.n}</td>
                  <td className="pr-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Number.isFinite(row.sat) ? row.sat : 0}%` }}
                        />
                      </div>
                      <span className="w-11 font-mono text-xs">{f1(row.sat)}%</span>
                    </div>
                  </td>
                  <td className="font-mono text-xs">{f1(row.score)}</td>
                  <td className="whitespace-nowrap font-mono text-xs">{f1(row.rt)} d</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <DataNeeded fields="at least one valid value for this dimension" compact />
      )}
    </Card>
  );
}

export function Badge({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "cyan" | "success" | "warning" | "danger" | "muted" | "purple";
}) {
  const tones = {
    cyan: "border-primary/25 bg-primary/10 text-primary",
    success: "border-success/25 bg-success/10 text-success",
    warning: "border-warning/25 bg-warning/10 text-warning",
    danger: "border-destructive/25 bg-destructive/10 text-destructive",
    muted: "border-border bg-muted/60 text-muted-foreground",
    purple: "border-secondary/25 bg-secondary/10 text-secondary",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-1 font-mono text-[10px] ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
