import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DocumentDivider, storedDocumentWidth } from "./DocumentDivider";

const show = () => {
  const onResize = vi.fn();
  render(<DocumentDivider className="divider" onResize={onResize} onDragging={vi.fn()} />);
  return { onResize, divider: screen.getByRole("separator", { name: "Width of the document" }) };
};

describe("the line between the conversation and a document", () => {
  it("changes the width with the arrow keys, never below what a document needs, and keeps it", () => {
    const { onResize, divider } = show();
    expect(storedDocumentWidth()).toBeNull();
    // jsdom lays nothing out: the width found is 0, so the least a document may have.
    fireEvent.keyDown(divider, { key: "ArrowLeft" });
    expect(onResize).toHaveBeenLastCalledWith(420);
    expect(storedDocumentWidth()).toBe(420);
  });

  it("goes back to the default share on a double-click", () => {
    window.localStorage.setItem("agent-workspace.split.chat-document", "900");
    const { onResize, divider } = show();
    expect(storedDocumentWidth()).toBe(900);
    fireEvent.doubleClick(divider);
    expect(onResize).toHaveBeenLastCalledWith(null);
    expect(storedDocumentWidth()).toBeNull();
  });
});
