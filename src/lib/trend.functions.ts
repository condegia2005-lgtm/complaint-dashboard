import { createServerFn } from "@tanstack/react-start";

type Input = { filters: string; summary: string };

const validateInput = (d: Input) => {
  if (typeof d?.summary !== "string" || d.summary.length > 20000) throw new Error("Invalid input");
  return { filters: String(d.filters ?? "").slice(0, 500), summary: d.summary };
};

const gatewayError = (e: unknown, fallback: string) => {
  console.error("AI generation failed", e);
  if (typeof e === "object" && e && "httpStatus" in e) {
    if (e.httpStatus === 429) return "AI đang quá tải, vui lòng thử lại sau ít phút.";
    if (e.httpStatus === 402) return "Đã hết credit AI cho workspace.";
  }
  return fallback;
};

export const summarizeTrend = createServerFn({ method: "POST" })
  .inputValidator(validateInput)
  .handler(async ({ data }) => {
    const { generateResponse } = await import("@lovable.dev/ai-gateway");
    try {
      const res = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions:
          "Bạn là chuyên gia phân tích chăm sóc khách hàng. Dựa vào số liệu khiếu nại đã tổng hợp, viết tóm tắt xu hướng bằng tiếng Việt: 1 câu tổng quan, rồi 3-5 gạch đầu dòng ngắn (bắt đầu bằng '- ') về xu hướng theo tháng, điểm nóng, và 1 gợi ý hành động. Chỉ dùng số liệu được cung cấp, không bịa.",
        input: `Bộ lọc đang chọn: ${data.filters || "Không có (toàn bộ dữ liệu)"}\n\nSố liệu:\n${data.summary}`,
      });
      const chunks: string[] = [];
      for (const output of res.output ?? []) {
        if (output.type === "message") {
          for (const content of output.content ?? []) {
            if (content.type === "output_text") chunks.push(content.text);
          }
        }
      }
      const text = chunks.join("\n").trim();
      return { text, error: null as string | null };
    } catch (e) {
      return { text: "", error: gatewayError(e, "Không tạo được tóm tắt. Vui lòng thử lại.") };
    }
  });

export const recommendActions = createServerFn({ method: "POST" })
  .inputValidator(validateInput)
  .handler(async ({ data }) => {
    const { generateResponse } = await import("@lovable.dev/ai-gateway");
    try {
      const res = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions:
          "Bạn là chuyên gia giữ chân khách hàng. Chỉ từ số liệu khiếu nại tổng hợp được cung cấp, viết bằng tiếng Việt gồm 4-6 gạch đầu dòng (bắt đầu bằng '- '). Mỗi dòng là một hành động thực tế, nêu ưu tiên và ít nhất một con số căn cứ có trong dữ liệu. Tập trung vào loại khiếu nại, sản phẩm, kênh, trạng thái chưa xử lý, thời gian phản hồi và hài lòng. Không suy ra tỷ lệ churn hay doanh thu khi không có mẫu số; không bịa thống kê. Nếu thiếu dữ liệu cho một nhận định thì bỏ qua nhận định đó.",
        input: `Bộ lọc đang chọn: ${data.filters || "Không có (toàn bộ dữ liệu)"}\n\nSố liệu:\n${data.summary}`,
      });
      const chunks: string[] = [];
      for (const output of res.output ?? []) {
        if (output.type === "message") {
          for (const content of output.content ?? []) {
            if (content.type === "output_text") chunks.push(content.text);
          }
        }
      }
      const text = chunks.join("\n").trim();
      return { text, error: null as string | null };
    } catch (e) {
      return { text: "", error: gatewayError(e, "Không tạo được khuyến nghị. Vui lòng thử lại.") };
    }
  });
