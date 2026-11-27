import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, RefreshCw, Sparkles } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { recommendActions } from "@/lib/trend.functions";
import { aggregatedSummary, summarySignature } from "@/lib/summary";
import type { R } from "@/lib/analytics";

export function AIRecommendations({ rows, filters }: { rows: R[]; filters: string }) {
  const fn = useServerFn(recommendActions);
  const [state, setState] = useState<{
    loading: boolean;
    text: string;
    error: string | null;
    key: string;
  }>({ loading: false, text: "", error: null, key: "" });
  const payload = useMemo(() => aggregatedSummary(rows), [rows]);
  const key = summarySignature(filters, payload);
  const reqId = useRef(0);

  useEffect(() => {
    reqId.current++;
    setState({ loading: false, text: "", error: null, key: "" });
  }, [key]);

  const run = async () => {
    if (!rows.length) return;
    const id = ++reqId.current;
    setState({ loading: true, text: "", error: null, key });
    const result = await fn({ data: { filters, summary: payload } }).catch(() => ({
      text: "",
      error: "Không tạo được khuyến nghị. Vui lòng thử lại.",
    }));
    if (id !== reqId.current) return;
    setState({ loading: false, text: result.text, error: result.error, key });
  };
  const lines = state.text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <section className="panel scan-line fade-up relative overflow-hidden p-6">
      <div className="relative z-10">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-xl border border-secondary/25 bg-secondary/15 p-3 text-secondary">
            <Bot size={22} />
          </span>
          <div className="mr-auto">
            <div className="eyebrow text-secondary">AI RETENTION COPILOT</div>
            <h2 className="mt-1 font-display text-xl font-semibold">
              Khuyến nghị giữ chân khách hàng
            </h2>
          </div>
          <button onClick={run} disabled={state.loading || !rows.length} className="btn-primary">
            {state.loading ? (
              <RefreshCw size={14} className="animate-spin" />
            ) : (
              <Sparkles size={14} />
            )}
            {state.text ? "Tạo lại khuyến nghị" : "Tạo khuyến nghị"}
          </button>
        </div>
        <p className="mt-4 max-w-3xl text-xs leading-relaxed text-muted-foreground">
          AI chỉ sử dụng số liệu tổng hợp từ {rows.length} khiếu nại theo bộ lọc hiện tại. Mỗi lần
          tạo sẽ sử dụng một phần credit AI.
        </p>
        <div className="mt-6 min-h-44 rounded-xl border border-border/70 bg-background/35 p-5">
          {!rows.length ? (
            <p className="text-sm text-muted-foreground">
              Không có dữ liệu phù hợp với bộ lọc. Hãy nới bộ lọc trước khi tạo khuyến nghị.
            </p>
          ) : state.loading ? (
            <div className="space-y-3 py-2" aria-label="AI is generating recommendations">
              {[94, 84, 90, 70, 80].map((width) => (
                <div
                  key={width}
                  className="h-3 animate-pulse rounded bg-muted"
                  style={{ width: `${width}%` }}
                />
              ))}
            </div>
          ) : state.error ? (
            <p className="text-sm text-destructive">{state.error}</p>
          ) : state.text ? (
            <div className="space-y-3 text-sm leading-relaxed">
              {lines.map((line, index) =>
                line.startsWith("-") || line.startsWith("•") ? (
                  <div key={index} className="flex gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-secondary" />
                    <span>{line.replace(/^[-•]\s*/, "").replace(/\*\*/g, "")}</span>
                  </div>
                ) : (
                  <p key={index} className="font-medium">
                    {line.replace(/\*\*/g, "")}
                  </p>
                ),
              )}
            </div>
          ) : (
            <div className="flex min-h-32 flex-col items-center justify-center text-center">
              <Sparkles className="mb-3 text-secondary" size={24} />
              <p className="text-sm font-medium">Sẵn sàng phân tích dữ liệu đang lọc</p>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                Bấm “Tạo khuyến nghị” để nhận các hành động giữ chân khách hàng có kèm căn cứ từ dữ
                liệu.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
