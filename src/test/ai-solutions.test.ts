import { describe, expect, it } from "vitest";
import { parseSolutions, TREND_MODEL } from "@/lib/ai-solutions";

describe("AI model and solution contract", () => {
  it("selects Claude for trend summaries as requested", () => {
    expect(TREND_MODEL).toBe("anthropic/claude-sonnet-5-5");
  });

  it("accepts an explicit insufficient-data result without inventing problems", () => {
    expect(parseSolutions('{"problems":[],"limitation":"Thiếu dữ liệu"}').problems).toEqual([]);
  });

  it("rejects a solution without alternatives and trade-offs", () => {
    expect(() =>
      parseSolutions(
        JSON.stringify({
          problems: [
            {
              title: "Delivery",
              evidence: "10 complaints",
              priority: "Cao",
              options: [],
              recommendation: "Investigate",
            },
          ],
          limitation: "",
        }),
      ),
    ).toThrow();
  });

  it("requires a trade-off for every proposed option", () => {
    const option = { title: "Contact", action: "Call customers", benefit: "Clarify issues", effort: "Thấp", metric: "Satisfaction score" };
    expect(() => parseSolutions(JSON.stringify({
      problems: [{ title: "Delivery", evidence: "10 complaints", priority: "Cao", options: [option, option], recommendation: "Contact first" }],
      limitation: "",
    }))).toThrow();
  });
});
