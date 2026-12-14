import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { resultText, useAppHost } from "./AppHostContext";
import { type AppMock, PreviewApp } from "./PreviewApp";

/** A page that shows what it gets, and calls a tool. */
function EchoPage() {
  const { toolInput, toolResult, callTool } = useAppHost();
  const [called, setCalled] = useState<string>();
  return (
    <div>
      <p>input: {JSON.stringify(toolInput)}</p>
      <p>result: {toolResult ? resultText(toolResult) : "none"}</p>
      <button type="button" onClick={async () => setCalled(resultText(await callTool("echo", { n: 2 })))}>
        call
      </button>
      {called && <p>called: {called}</p>}
    </div>
  );
}

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

describe("PreviewApp", () => {
  it("gives the page its sample input and result, and answers its tool calls", async () => {
    const mock: AppMock = { toolInput: { n: 1 }, toolResult: text("first"), callTool: (name, args) => text(`${name} ${args.n}`) };
    render(<PreviewApp Page={EchoPage} loadMock={async () => mock} />);
    expect(await screen.findByText('input: {"n":1}')).toBeInTheDocument();
    expect(screen.getByText("result: first")).toBeInTheDocument();
    expect(screen.getByText(/Preview with sample data/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "call" }));
    expect(await screen.findByText("called: echo 2")).toBeInTheDocument();
  });

  it("answers a tool call with the sample result when the mock has no callTool", async () => {
    render(<PreviewApp Page={EchoPage} loadMock={async () => ({ toolInput: {}, toolResult: text("same") })} />);
    await userEvent.click(await screen.findByRole("button", { name: "call" }));
    expect(await screen.findByText("called: same")).toBeInTheDocument();
  });

  it("says so when the sample data does not load", async () => {
    render(<PreviewApp Page={EchoPage} loadMock={() => Promise.reject(new Error("no such module"))} />);
    expect(await screen.findByText("no such module")).toBeInTheDocument();
  });
});
