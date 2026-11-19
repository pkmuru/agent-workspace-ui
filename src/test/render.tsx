import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { type ChatActions, ChatActionsContext } from "@/chat/ChatActions";

export function renderWithProviders(ui: ReactElement, actions: Partial<ChatActions> = {}) {
  const value: ChatActions = {
    send: async () => {},
    running: false,
    getAccessToken: async () => undefined,
    ...actions,
  };
  return render(
    <MantineProvider>
      <ChatActionsContext.Provider value={value}>{ui}</ChatActionsContext.Provider>
    </MantineProvider>,
  );
}
