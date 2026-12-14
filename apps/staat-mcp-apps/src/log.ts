import { createLogger } from "@staat-app/logging/logger";

/** The MCP apps' logger: every line names them. Never log tokens or personal data. */
export const log = createLogger("staat-mcp-apps");
