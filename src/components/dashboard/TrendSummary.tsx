import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { summarizeTrend } from "@/lib/trend.functions";
import { aggregatedSummary, summarySignature } from "@/lib/summary";
import type { R } from "@/lib/analytics";
import { Button } from "@/components/ui/button";

export function TrendSummary({ rows, filters }: { rows: R[]; filters: string }) {
  const fn = useServerFn(summarizeTrend);
  const [state, setState] = useState<{
    loading: boolean;
    text: string;
    error: string | null;
    key: string;
  }>({ loading: false, text: "", error: null, key: "" });
  const payload = useMemo(() => aggregatedSummary(rows), [rows]);
  const key = summarySignature(filters, payload);
  const reqId = useRef(0);

  const run = useCallback(async () => {
    if (!rows.length) return;
    const id = ++reqId.current;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    const result = await fn({ data: { filters, summary: payload } }).catch(() => ({
      text: "",
      error: "Không tạo được tóm tắt. Vui lòng thử lại.",
    }));
    if (id !== reqId.current) return;
    setState({ loading: false, text: result.text, error: result.error, key });
  }, [filters, fn, key, payload, rows.length]);

  useEffect(() => {
    if (!rows.length) {
      reqId.current++;
      setState({ loading: false, text: "", error: null, key });
      return undefined;
    }
    const timer = setTimeout(run, 600);
    return () => clearTimeout(timer);
  }, [key, rows.length, run]);

  const lines = state.text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const stale = state.key !== key;
  return (
    <section className="panel panel-hover fade-up flex flex-col p-5">
      <div className="mb-1 flex items-center gap-2">
        <span className="rounded-lg bg-secondary/15 p-2 text-secondary">
          <Sparkles size={15} />
        </span>
        <h3 className="mr-auto font-display text-base font-semibold">Tóm tắt xu hướng · Claude</h3>
        <Button
          variant="outline"
          size="sm"
          onClick={run}
          disabled={state.loading || !rows.length}
          className="field inline-flex items-center gap-1.5 text-xs disabled:opacity-50"
        >
          <RefreshCw size={12} className={state.loading ? "animate-spin" : ""} />
          Làm mới
        </Button>
      </div>
      <p className="eyebrow mb-4 mt-2">
        {filters || "Toàn bộ dữ liệu"} · {rows.length} khiếu nại
      </p>
      {!rows.length ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Không có khiếu nại nào khớp với bộ lọc đang chọn. Hãy nới bớt bộ lọc để xem tóm tắt.
        </p>
      ) : state.error ? (
        <p className="text-sm text-destructive">{state.error}</p>
      ) : state.loading || (stale && !state.text) ? (
        <div className="space-y-3 py-2" aria-label="AI is summarizing">
          {[92, 78, 86, 62].map((width) => (
            <div
              key={width}
              className="h-3 animate-pulse rounded bg-muted"
              style={{ width: `${width}%` }}
            />
          ))}
        </div>
      ) : (
        <div className={`space-y-3 text-sm leading-relaxed ${stale ? "opacity-50" : ""}`}>
          {lines.map((line, index) =>
            line.startsWith("-") || line.startsWith("•") ? (
              <div key={index} className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                <span>{line.replace(/^[-•]\s*/, "").replace(/\*\*/g, "")}</span>
              </div>
            ) : (
              <p key={index} className="font-medium text-foreground">
                {line.replace(/\*\*/g, "")}
              </p>
            ),
          )}
        </div>
      )}
    </section>
  );
}
