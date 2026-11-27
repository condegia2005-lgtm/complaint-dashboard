import { grp, stat, type R } from "@/lib/analytics";

export type RiskLevel = "High" | "Watch" | "Low";
export type RiskRow = { row: R; signals: string[]; level: RiskLevel };

export function churnRisk(rows: R[]): RiskRow[] {
  const averageResponse = stat(rows).rt;
  return rows.map((row) => {
    const signals: string[] = [];
    if (row.sat === false) signals.push("Marked unsatisfied");
    if (Number.isFinite(row.score) && row.score <= 2) signals.push("Satisfaction score ≤ 2");
    if (row.status && !["resolved", "closed"].includes(row.status.toLowerCase()))
      signals.push(`Status: ${row.status}`);
    if (Number.isFinite(row.rt) && Number.isFinite(averageResponse) && row.rt > averageResponse) {
      signals.push(`Response ${row.rt.toFixed(1)}d > ${averageResponse.toFixed(1)}d average`);
    }
    return {
      row,
      signals,
      level: signals.length >= 2 ? "High" : signals.length === 1 ? "Watch" : "Low",
    };
  });
}

export function riskCounts(risks: RiskRow[]) {
  return (["High", "Watch", "Low"] as const).map((level) => ({
    k: level,
    n: risks.filter((risk) => risk.level === level).length,
  }));
}

export function priorityActions(rows: R[]): string[] {
  if (!rows.length) return [];
  const actions: string[] = [];
  const unresolved = rows.filter(
    (row) => row.status && !["resolved", "closed"].includes(row.status.toLowerCase()),
  );
  if (unresolved.length && unresolved.some((row) => row.type)) {
    const top = grp(
      unresolved.filter((row) => row.type),
      (row) => row.type,
    )[0];
    if (top)
      actions.push(
        `Resolve ${top.k} first: ${top.n} unresolved complaints, ${((top.n / rows.length) * 100).toFixed(1)}% of the filtered dataset.`,
      );
  }
  if (rows.some((row) => row.prod) && rows.some((row) => typeof row.sat === "boolean")) {
    const products = grp(
      rows.filter((row) => row.prod),
      (row) => row.prod,
    ).filter((group) => Number.isFinite(group.sat));
    const lowest = [...products].sort((a, b) => a.sat - b.sat)[0];
    if (lowest)
      actions.push(
        `Review the ${lowest.k} experience: ${lowest.sat.toFixed(1)}% satisfied across ${lowest.n} complaints.`,
      );
  }
  if (rows.some((row) => row.agent) && rows.some((row) => Number.isFinite(row.rt))) {
    const agents = grp(
      rows.filter((row) => row.agent),
      (row) => row.agent,
    ).filter((group) => Number.isFinite(group.rt));
    const slowest = [...agents].sort((a, b) => b.rt - a.rt)[0];
    if (slowest)
      actions.push(
        `Coach ${slowest.k} on response speed: ${slowest.rt.toFixed(1)} days on average across ${slowest.n} cases.`,
      );
  }
  const risks = churnRisk(rows);
  const high = risks.filter((risk) => risk.level === "High");
  if (high.length)
    actions.push(
      `Follow up with ${high.length} high-risk complaints showing at least two negative service signals.`,
    );
  return actions.slice(0, 4);
}
