import "@mantine/core/styles.css";
import "@staat-app/brand/brand.css";
import { type ComponentType, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HostedApp } from "./HostedApp";
import { type AppMock, PreviewApp } from "./PreviewApp";

export interface McpAppPage {
  /** The app's name, as the host sees it in the handshake. */
  name: string;
  /** Its version, as the host sees it. */
  version: string;
  /** The page; it reads the tool's input and result with useAppHost(). */
  Page: ComponentType;
  /** Its sample data, for the page opened on its own: `() => import("./xMock").then((m) => m.xMock)`. */
  loadMock: () => Promise<AppMock>;
}

/**
 * Renders a page into #root: connected to the chat when it is shown in one (in an iframe), else
 * as a preview with its sample data. Call it once, from the page's main.tsx.
 */
export function mountMcpApp({ name, version, Page, loadMock }: McpAppPage): void {
  const inHost = window.parent !== window;
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      {inHost ? <HostedApp name={name} version={version} Page={Page} /> : <PreviewApp Page={Page} loadMock={loadMock} />}
    </StrictMode>,
  );
}
