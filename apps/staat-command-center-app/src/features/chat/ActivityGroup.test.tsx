import { MantineProvider } from "@mantine/core";
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActivityGroup } from "./ActivityGroup";

const show = (askingAgent?: string) =>
  render(
    <MantineProvider>
      <ActivityGroup steps={[]} running interrupts={[]} askingAgent={askingAgent} />
    </MantineProvider>,
  );

afterEach(() => vi.useRealTimers());

describe("ActivityGroup while the agent works", () => {
  it("says it is working, without a clock", () => {
    show();
    expect(screen.getByText("Working on your request…")).toBeInTheDocument();
  });

  it("says which agent it is asking, for how long, and after a while that the user may leave", () => {
    vi.useFakeTimers();
    show("HR Assistant");
    expect(screen.getByText("Asking HR Assistant…")).toBeInTheDocument();
    expect(screen.queryByText(/You can leave this chat/)).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(65_000));
    expect(screen.getByText("· 1m 05s")).toBeInTheDocument();
    expect(screen.getByText(/You can leave this chat/)).toBeInTheDocument();
  });
});
