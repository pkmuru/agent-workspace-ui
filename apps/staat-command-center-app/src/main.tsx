import "@mantine/core/styles.css";
import "@mantine/charts/styles.css";
import "mantine-datatable/styles.css";
import "@staat-app/brand/brand.css";
import { Alert, Center, List, MantineProvider } from "@mantine/core";
import { theme } from "@staat-app/brand/theme";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { queryClient } from "@/api/queryClient";
import { App } from "@/app/App";
import { AuthProvider } from "@/auth/AuthProvider";
import { createMsal } from "@/auth/msal";
import { configErrors } from "@/config";
import { AgentClientProvider } from "@/lib/agent-server/AgentClientContext";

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
            Edit src/config/auth.config.ts and api.config.ts.
          </Alert>
        </Center>
      </MantineProvider>,
    );
    return;
  }

  const msal = await createMsal();

  root.render(
    <StrictMode>
      <MantineProvider theme={theme} defaultColorScheme="auto">
        <AuthProvider msal={msal}>
          <QueryClientProvider client={queryClient}>
            <AgentClientProvider>
              <App />
            </AgentClientProvider>
          </QueryClientProvider>
        </AuthProvider>
      </MantineProvider>
    </StrictMode>,
  );
}

void start();
