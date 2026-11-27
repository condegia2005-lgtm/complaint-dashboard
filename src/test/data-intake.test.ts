import { describe, expect, it } from "vitest";
import { stat } from "@/lib/analytics";
import { parseFlexibleRows, profileRows, suggestMapping } from "@/lib/data-intake";
import { churnRisk } from "@/lib/retention";

describe("Dynamic data intake", () => {
  it("profiles arbitrary headers, missing cells, data types, and exact duplicate rows", () => {
    const rows = [
      { "Case Ref": "A-1", Opened: "01/15/2025", CSAT: 4, Note: "" },
      { "Case Ref": "A-1", Opened: "01/15/2025", CSAT: 4, Note: "" },
      { "Case Ref": "A-2", Opened: "02/10/2025", CSAT: 2, Note: "Slow" },
    ];
    const profile = profileRows(rows);

    expect(profile.totalRows).toBe(3);
    expect(profile.totalColumns).toBe(4);
    expect(profile.duplicateRows).toBe(1);
    expect(profile.missingCells).toBe(2);
    expect(profile.columns.find((column) => column.name === "Opened")?.type).toBe("date");
    expect(profile.columns.find((column) => column.name === "CSAT")?.type).toBe("number");
  });

  it("maps differently named source columns and parses their values", () => {
    const rows = [
      {
        "Ticket ID": "T-9",
        "Created At": "03/05/2025",
        "Issue Type": "Billing",
        "Contact Channel": "Chat",
        "Case Status": "Pending",
        "Resolution Days": "4.5",
        CSAT: "2",
        "Customer Satisfied": "No",
      },
    ];
    const columns = Object.keys(rows[0]!);
    const mapping = suggestMapping(columns);
    const parsed = parseFlexibleRows(rows, mapping);

    expect(mapping.id).toBe("Ticket ID");
    expect(mapping.type).toBe("Issue Type");
    expect(mapping.rt).toBe("Resolution Days");
    expect(parsed.data).toHaveLength(1);
    expect(parsed.data[0]).toMatchObject({
      id: "T-9",
      m: "2025-03",
      q: "Q1",
      type: "Billing",
      ch: "Chat",
      status: "Pending",
      rt: 4.5,
      score: 2,
      sat: false,
    });
  });

  it("keeps records usable when optional numeric or satisfaction values are missing", () => {
    const rows = [
      { Issue: "Delivery", Score: 4, Happy: "Yes" },
      { Issue: "Billing", Score: "", Happy: "" },
    ];
    const mapping = suggestMapping(Object.keys(rows[0]!));
    mapping.type = "Issue";
    mapping.score = "Score";
    mapping.sat = "Happy";
    const parsed = parseFlexibleRows(rows, mapping);
    const summary = stat(parsed.data);

    expect(parsed.data).toHaveLength(2);
    expect(summary.n).toBe(2);
    expect(summary.score).toBe(4);
    expect(summary.sat).toBe(100);
  });

  it("supports 1,000 dynamic rows without hardcoded source headers", () => {
    const rows = Array.from({ length: 1000 }, (_, index) => ({
      "Ticket ID": `T-${index}`,
      "Issue Type": index % 2 ? "Delivery" : "Billing",
      "Resolution Days": index % 7,
    }));
    const mapping = suggestMapping(Object.keys(rows[0]!));
    const parsed = parseFlexibleRows(rows, mapping);

    expect(parsed.data).toHaveLength(1000);
    expect(stat(parsed.data).n).toBe(1000);
    expect(parsed.q.badNum).toBe(0);
  });

  it("labels two observed negative service signals as high risk, not actual churn", () => {
    const rows = [{ Issue: "Billing", State: "Pending", Happy: "No" }];
    const mapping = suggestMapping(Object.keys(rows[0]!));
    mapping.type = "Issue";
    mapping.status = "State";
    mapping.sat = "Happy";
    const parsed = parseFlexibleRows(rows, mapping);
    const [risk] = churnRisk(parsed.data);

    expect(risk?.level).toBe("High");
    expect(risk?.signals).toEqual(["Marked unsatisfied", "Status: Pending"]);
  });
});
