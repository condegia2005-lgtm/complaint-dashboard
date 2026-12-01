import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "@/routes/index";

// The dashboard must start empty: Data Management first, no numbers anywhere until a file is confirmed.
describe("Empty start state", () => {
  it("opens on Data Management with no dataset and no analytics values", () => {
    render(<App />);

    expect(screen.getByText("AWAITING DATA")).toBeInTheDocument();
    expect(screen.getByText("No active dataset")).toBeInTheDocument();
    expect(
      screen.getByText("Every analytics module stays empty until a file is confirmed here."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Total complaints")).not.toBeInTheDocument();
    expect(screen.queryByText("Key findings")).not.toBeInTheDocument();
  });

  it("keeps every other module blank until a file is imported", () => {
    render(<App />);

    const [overviewButton] = screen.getAllByRole("button", { name: "Overview" });
    if (!overviewButton) throw new Error("Overview navigation button was not rendered");
    fireEvent.click(overviewButton);

    expect(
      screen.getByText("Analytics stay empty until a file is imported."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Total complaints")).not.toBeInTheDocument();
    expect(screen.queryByText("Complaint volume over time")).not.toBeInTheDocument();
  });
});
