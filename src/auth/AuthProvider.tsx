import { InteractionRequiredAuthError, InteractionStatus, type PublicClientApplication } from "@azure/msal-browser";
import { MsalProvider, useIsAuthenticated, useMsal } from "@azure/msal-react";
import { Button, Center, Loader, Paper, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { IconBrandWindows, IconSparkles } from "@tabler/icons-react";
import { type ReactNode, useCallback, useMemo } from "react";
import { AuthContext, type AuthContextValue } from "./AuthContext";
import { loginScopes } from "./msal";

const NO_AUTH: AuthContextValue = {
  mode: "none",
  user: { name: "Local developer", username: "auth disabled" },
  getAccessToken: async () => undefined,
  signOut: () => {},
};

export function AuthProvider({ msal, children }: { msal?: PublicClientApplication; children: ReactNode }) {
  if (!msal) return <AuthContext.Provider value={NO_AUTH}>{children}</AuthContext.Provider>;
  return (
    <MsalProvider instance={msal}>
      <MsalGate>{children}</MsalGate>
    </MsalProvider>
  );
}

function MsalGate({ children }: { children: ReactNode }) {
  const { instance, accounts, inProgress } = useMsal();
  const isAuthenticated = useIsAuthenticated();
  const account = instance.getActiveAccount() ?? accounts[0];

  const getAccessToken = useCallback(async () => {
    const active = instance.getActiveAccount() ?? instance.getAllAccounts()[0];
    if (!active) throw new Error("Not signed in");
    try {
      const result = await instance.acquireTokenSilent({ scopes: loginScopes(), account: active });
      return result.accessToken;
    } catch (error) {
      if (error instanceof InteractionRequiredAuthError) {
        // Consent or MFA needed: hand over to Entra ID. The page navigates away.
        await instance.acquireTokenRedirect({ scopes: loginScopes(), account: active });
      }
      throw error;
    }
  }, [instance]);

  const value = useMemo<AuthContextValue>(
    () => ({
      mode: "msal",
      user: { name: account?.name ?? account?.username ?? "Signed in", username: account?.username },
      getAccessToken,
      signOut: () => void instance.logoutRedirect({ account }),
    }),
    [account, getAccessToken, instance],
  );

  if (inProgress !== InteractionStatus.None && !isAuthenticated) {
    return (
      <Center h="100vh">
        <Loader />
      </Center>
    );
  }

  if (!isAuthenticated) {
    return (
      <Center h="100vh" p="md">
        <Paper withBorder radius="lg" p="xl" maw={420} w="100%">
          <Stack align="center" gap="md">
            <ThemeIcon size={56} radius="xl" variant="light">
              <IconSparkles size={30} />
            </ThemeIcon>
            <Title order={3}>Agent Workspace</Title>
            <Text c="dimmed" ta="center" size="sm">
              Sign in with your work account to talk to the assistant.
            </Text>
            <Button
              leftSection={<IconBrandWindows size={18} />}
              onClick={() => void instance.loginRedirect({ scopes: loginScopes() })}
              fullWidth
            >
              Sign in with Microsoft
            </Button>
          </Stack>
        </Paper>
      </Center>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
