import type { AppMock } from "@/PreviewApp";

/** hello_greet called with "Ada", as a chat would show it: a tool without a backend answers with its arguments. */
export const helloMock: AppMock = {
  toolInput: { name: "Ada" },
  toolResult: {
    content: [{ type: "text", text: 'Shown to the user in the app "Hello". What the app shows is not returned here.' }],
    structuredContent: { name: "Ada" },
  },
};
