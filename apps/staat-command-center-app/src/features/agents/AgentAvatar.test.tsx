import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import copilotOutline from "@/assets/copilot-bw.svg";
import microsoftCopilotLogo from "@/assets/microsoft-copilot.svg";
import { M365AgentAvatar } from "./AgentAvatar";

function draw(id: string) {
  return render(
    <MantineProvider>
      <M365AgentAvatar agent={{ id }} size={40} />
    </MantineProvider>,
  ).container;
}

describe("M365AgentAvatar", () => {
  it("gives Microsoft 365 Copilot its colour logo", () => {
    const drawn = draw("bizchat-as-gpt-scenario");
    expect(drawn.querySelector("img")?.getAttribute("src")).toBe(microsoftCopilotLogo);
    expect(drawn.querySelector('[data-icon="copilot-outline"]')).toBeNull();
  });

  it("gives every other agent the outline Copilot logo, with no text", () => {
    const drawn = draw("T_1");
    const outline = drawn.querySelector<HTMLElement>('[data-icon="copilot-outline"]');
    expect(outline?.getAttribute("style")).toContain(copilotOutline);
    expect(drawn.querySelector("img")).toBeNull();
    expect(drawn.querySelector(".mantine-Avatar-placeholder")?.textContent).toBe("");
  });
});
