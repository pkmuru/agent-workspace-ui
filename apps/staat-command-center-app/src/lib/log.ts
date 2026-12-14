import { createLogger } from "@staat-app/logging/logger";

/** The app's logger: every line names this app. Never log tokens or personal data. */
export const log = createLogger("staat-command-center-app");
