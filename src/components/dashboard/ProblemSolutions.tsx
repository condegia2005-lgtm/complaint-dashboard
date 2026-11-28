import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { GitBranch, LoaderCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/dashboard/ui";
import type { R } from "@/lib/analytics";
import type { Solutions } from "@/lib/ai-solutions";
import { aggregatedSummary, summarySignature } from "@/lib/summary";
import { suggestSolutions } from "@/lib/trend.functions";

export function ProblemSolutions({ rows, filters }: { rows: R[]; filters: string }) {
  const fn = useServerFn(suggestSolutions);
  const payload = useMemo(() => aggregatedSummary(rows), [rows]);
  const key = summarySignature(filters, payload);
  const requestId = useRef(0);
  const [state, setState] = useState<{
    key: string;
    loading: boolean;
    solutions: Solutions | null;
    error: string | null;
  }>({ key: "", loading: false, solutions: null, error: null });

  useEffect(() => {
    const counter = requestId;
    counter.current++;
    setState({ key, loading: false, solutions: null, error: null });
    return () => {
      counter.current++;
    };
  }, [key]);

  const run = async () => {
    if (!rows.length) return;
    const id = ++requestId.current;
    setState({ key, loading: true, solutions: null, error: null });
    const result = await fn({ data: { filters, summary: payload } }).catch(() => ({
      solutions: null,
      error: "Không tạo được phương án xử lý. Vui lòng thử lại.",
    }));
    if (id !== requestId.current) return;
    setState({ key, loading: false, ...result });
  };
  const current = state.key === key;

  return (
    <section className="py-5" aria-labelledby="problem-solutions-title">
      <div className="flex flex-wrap items-center gap-3 border-b border-border pb-4">
        <GitBranch className="text-primary" size={22} />
        <div className="mr-auto min-w-0">
          <h2 id="problem-solutions-title" className="font-display text-xl font-semibold">
            Vấn đề & phương án xử lý
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {filters || "Toàn bộ dữ liệu"} · {rows.length} khiếu nại
          </p>
        </div>
        <Button onClick={run} disabled={!rows.length || (current && state.loading)}>
          {current && state.loading ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
          {current && state.solutions ? "Tạo lại phương án" : "Đề xuất phương án"}
        </Button>
      </div>
      <div className="mt-5 min-h-24" aria-live="polite">
        {!rows.length ? (
          <p className="text-sm text-muted-foreground">
            Không có khiếu nại khớp với bộ lọc đang chọn.
          </p>
        ) : current && state.loading ? (
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <LoaderCircle className="animate-spin text-primary" size={18} />
            Đang phân tích vấn đề và so sánh phương án…
          </div>
        ) : current && state.error ? (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        ) : current && state.solutions ? (
          <div className="space-y-8">
            {state.solutions.problems.map((problem, index) => (
              <article key={index} className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-sm text-primary">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="font-display text-lg font-semibold">{problem.title}</h3>
                  <Badge tone={problem.priority === "Cao" ? "warning" : "muted"}>
                    Ưu tiên {problem.priority.toLowerCase()}
                  </Badge>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground">Căn cứ: </span>
                  {problem.evidence}
                </p>
                <div className="grid items-stretch gap-3 lg:grid-cols-3">
                  {problem.options.map((option, optionIndex) => (
                    <div
                      key={optionIndex}
                      className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="eyebrow text-primary">
                          Phương án {String.fromCharCode(65 + optionIndex)}
                        </span>
                        <Badge tone="muted">Nguồn lực: {option.effort.toLowerCase()}</Badge>
                      </div>
                      <h4 className="font-semibold">{option.title}</h4>
                      <p className="text-sm leading-relaxed">{option.action}</p>
                      <dl className="space-y-3 text-xs leading-relaxed">
                        <div>
                          <dt className="mb-1 font-medium text-success">Lợi ích kỳ vọng</dt>
                          <dd className="text-muted-foreground">{option.benefit}</dd>
                        </div>
                        <div>
                          <dt className="mb-1 font-medium text-warning">Hạn chế / rủi ro</dt>
                          <dd className="text-muted-foreground">{option.tradeoff}</dd>
                        </div>
                        <div>
                          <dt className="mb-1 font-medium text-primary">Chỉ số theo dõi</dt>
                          <dd className="text-muted-foreground">{option.metric}</dd>
                        </div>
                      </dl>
                    </div>
                  ))}
                </div>
                <p className="border-l-2 border-primary pl-4 text-sm leading-relaxed">
                  <span className="font-semibold text-primary">Phương án ưu tiên: </span>
                  {problem.recommendation}
                </p>
              </article>
            ))}
            {state.solutions.limitation && (
              <p className="text-sm text-muted-foreground">{state.solutions.limitation}</p>
            )}
            <p className="border-t border-border pt-4 text-xs text-muted-foreground">
              Lợi ích và nguồn lực là ước tính cần kiểm chứng, không phải kết quả đã đạt.
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có phương án cho bộ lọc hiện tại.</p>
        )}
      </div>
    </section>
  );
}
