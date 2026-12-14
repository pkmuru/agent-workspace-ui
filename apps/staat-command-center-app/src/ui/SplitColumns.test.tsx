import { MantineProvider, Splitter } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SplitColumns } from "./SplitColumns";

const KEY = "agent-workspace.split.test";

function columns() {
  return render(
    <MantineProvider>
      <SplitColumns storageKey="test" stackBelow="wide">
        <Splitter.Pane defaultSize={60} min={20} data-testid="left">Left</Splitter.Pane>
        <Splitter.Pane defaultSize={40} min={20} data-testid="right">Right</Splitter.Pane>
      </SplitColumns>
    </MantineProvider>,
  );
}

describe("SplitColumns", () => {
  it("shows the columns at their designed widths, with a divider between them", () => {
    columns();
    expect(screen.getByTestId("left")).toHaveStyle({ flexBasis: "60%" });
    expect(screen.getByTestId("right")).toHaveStyle({ flexBasis: "40%" });
    expect(screen.getAllByRole("separator")).toHaveLength(1);
  });

  it("opens with the widths kept from last time", () => {
    localStorage.setItem(KEY, JSON.stringify([35, 65]));
    columns();
    expect(screen.getByTestId("left")).toHaveStyle({ flexBasis: "35%" });
    expect(screen.getByTestId("right")).toHaveStyle({ flexBasis: "65%" });
  });

  it.each([
    ["for another number of columns", [20, 30, 50]],
    ["in another unit", ["300px", 40]],
    ["that are not widths", ["wide", null]],
    ["with an empty column", [0, 100]],
  ])("ignores kept widths %s", (_, stored) => {
    localStorage.setItem(KEY, JSON.stringify(stored));
    columns();
    expect(screen.getByTestId("left")).toHaveStyle({ flexBasis: "60%" });
  });

  it("ignores what is not JSON", () => {
    localStorage.setItem(KEY, "{");
    columns();
    expect(screen.getByTestId("left")).toHaveStyle({ flexBasis: "60%" });
  });

  it("keeps a width set with the keyboard", () => {
    const { unmount } = columns();
    fireEvent.keyDown(screen.getByRole("separator"), { key: "ArrowRight" });
    expect(screen.getByTestId("left")).toHaveStyle({ flexBasis: "61%" });
    // The write waits for the width to settle; leaving the page does it at once.
    unmount();
    expect(JSON.parse(localStorage.getItem(KEY) ?? "null")).toEqual([61, 39]);
  });
});
