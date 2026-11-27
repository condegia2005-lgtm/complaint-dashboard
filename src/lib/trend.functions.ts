import { createServerFn } from "@tanstack/react-start";

type Input = { filters: string; summary: string };

export const summarizeTrend = createServerFn({ method: "POST" })
  .inputValidator((d: Input) => {
    if (typeof d?.summary !== "string" || d.summary.length > 20000) throw new Error("Invalid input");
    return { filters: String(d.filters ?? "").slice(0, 500), summary: d.summary };
  })
  .handler(async ({ data }) => {
    const { generateResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    try {
      const res = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions:
          "Bạn là chuyên gia phân tích chăm sóc khách hàng. Dựa vào số liệu khiếu nại đã tổng hợp, viết tóm tắt xu hướng bằng tiếng Việt: 1 câu tổng quan, rồi 3-5 gạch đầu dòng ngắn (bắt đầu bằng '- ') về xu hướng theo tháng, điểm nóng, và 1 gợi ý hành động. Chỉ dùng số liệu được cung cấp, không bịa.",
        input: `Bộ lọc đang chọn: ${data.filters || "Không có (toàn bộ dữ liệu)"}\n\nSố liệu:\n${data.summary}`,
      });
      const text = (res.output ?? [])
        .flatMap((o: any) => (o.type === "message" ? o.content ?? [] : []))
        .filter((c: any) => c.type === "output_text")
        .map((c: any) => c.text)
        .join("\n")
        .trim();
      return { text, error: null as string | null };
    } catch (e) {
      console.error("summarizeTrend failed", e);
      if (e instanceof GatewayError) {
        if (e.httpStatus === 429) return { text: "", error: "AI đang quá tải, vui lòng thử lại sau ít phút." };
        if (e.httpStatus === 402) return { text: "", error: "Đã hết credit AI cho workspace." };
      }
      return { text: "", error: "Không tạo được tóm tắt. Vui lòng thử lại." };
    }
  });
