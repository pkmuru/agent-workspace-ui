import type { ChatError } from "./agentTypes";

/** What to tell the user when a call to the Agent Server fails (the chat stream, the assistants list). */
export function toChatError(error: unknown): ChatError {
  const status = (error as { status?: number } | undefined)?.status;
  if (status === 401) return { status, message: "Your session has expired or you are not authorised. Sign in again." };
  if (status === 403) return { status, message: "You don't have access to this agent or conversation." };
  if (status === 404) return { status, message: "This conversation no longer exists on the server." };
  if (status === 409) return { status, message: "The agent is still busy with this conversation. Try again in a moment." };
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : JSON.stringify(error);
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return { status, message: "Can't reach the agent server. Check the connection or its CORS settings." };
  }
  return { status, message: message || "The agent reported an error." };
}
