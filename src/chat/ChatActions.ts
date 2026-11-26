import { createContext, useContext } from "react";

/** Lets tool components act on the conversation (e.g. "Summarise this email"). */
export interface ChatActions {
  send: (text: string) => Promise<void>;
  running: boolean;
  /** Bearer token for our own API (e.g. the people picker's search). */
  getApiToken: () => Promise<string | undefined>;
}

export const ChatActionsContext = createContext<ChatActions | null>(null);

export function useChatActions(): ChatActions {
  const value = useContext(ChatActionsContext);
  if (!value) throw new Error("useChatActions must be used inside ChatActionsContext");
  return value;
}
