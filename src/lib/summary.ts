import { corr, grp, stat, type R } from "@/lib/analytics";

export const f1 = (value: number) => (Number.isFinite(value) ? value.toFixed(1) : "N/A");

export function aggregatedSummary(rows: R[]) {
  const formatGroups = (groups: ReturnType<typeof grp>) =>
    groups
      .slice(0, 20)
      .map(
        (group) =>
          `${group.k}: n=${group.n}, sat=${f1(group.sat)}%, score=${f1(group.score)}, rt=${f1(group.rt)}d`,
      )
      .join("; ");
  const stats = stat(rows);
  const lines = [
    `Total: ${stats.n} complaints, satisfied ${f1(stats.sat)}%, average score ${f1(stats.score)}, average response ${f1(stats.rt)} days, response-time/score correlation ${f1(corr(rows))}`,
  ];
  const dimensions = [
    ["Month", "m"],
    ["Complaint type", "type"],
    ["Status", "status"],
    ["Channel", "ch"],
    ["Region", "reg"],
    ["Product", "prod"],
    ["Agent", "agent"],
    ["Response efficiency", "eff"],
  ] as const;
  dimensions.forEach(([label, key]) => {
    const present = rows.filter((row) => Boolean(row[key]));
    if (present.length) {
      const groups = grp(present, (row) => row[key]);
      if (key === "m") groups.sort((a, b) => (a.k < b.k ? -1 : 1));
      lines.push(`${label}: ${formatGroups(groups)}`);
    }
  });
  return lines.join("\n");
}

export function summarySignature(filters: string, payload: string) {
  let hash = 2166136261;
  const input = `${filters}|${payload}`;
  for (let index = 0; index < input.length; index++) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}
