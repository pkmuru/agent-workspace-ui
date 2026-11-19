import "@mantine/core/styles.css";
import { Alert, Center, List, MantineProvider } from "@mantine/core";
import type { PublicClientApplication } from "@azure/msal-browser";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AgentClientProvider } from "./agent/AgentClientContext";
import { App } from "./App";
import { AuthProvider } from "./auth/AuthProvider";
import { createMsal } from "./auth/msal";
import { config, configErrors } from "./config";
import { theme } from "./theme";

const root = createRoot(document.getElementById("root")!);

async function start() {
  const errors = configErrors();
  if (errors.length > 0) {
    root.render(
      <MantineProvider theme={theme} defaultColorScheme="auto">
        <Center h="100vh" p="md">
          <Alert color="red" title="The app is not configured" maw={520}>
            <List size="sm">
              {errors.map((e) => (
                <List.Item key={e}>{e}</List.Item>
              ))}
            </List>
            Edit web/src/config/auth.config.ts and api.config.ts.
          </Alert>
        </Center>
      </MantineProvider>,
    );
    return;
  }

  let msal: PublicClientApplication | undefined;
  if (config.authMode === "msal") msal = await createMsal();

  root.render(
    <StrictMode>
      <MantineProvider theme={theme} defaultColorScheme="auto">
        <AuthProvider msal={msal}>
          <AgentClientProvider>
            <App />
          </AgentClientProvider>
        </AuthProvider>
      </MantineProvider>
    </StrictMode>,
  );
}

void start();
