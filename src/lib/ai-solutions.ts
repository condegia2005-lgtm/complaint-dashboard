import { z } from "zod";

export const TREND_MODEL = "anthropic/claude-sonnet-5-5";

const optionSchema = z
  .object({
    title: z.string().min(1),
    action: z.string().min(1),
    benefit: z.string().min(1),
    tradeoff: z.string().min(1),
    effort: z.enum(["Thấp", "Trung bình", "Cao"]),
    metric: z.string().min(1),
  })
  .strict();

export const solutionsSchema = z
  .object({
    problems: z
      .array(
        z
          .object({
            title: z.string().min(1),
            evidence: z.string().min(1),
            priority: z.enum(["Cao", "Trung bình", "Thấp"]),
            options: z.array(optionSchema).min(2).max(3),
            recommendation: z.string().min(1),
          })
          .strict(),
      )
      .max(3),
    limitation: z.string(),
  })
  .strict();

export type Solutions = z.infer<typeof solutionsSchema>;

export function parseSolutions(text: string): Solutions {
  return solutionsSchema.parse(JSON.parse(text));
}
