import { AuthError, BrowserAuthErrorCodes, type EventMessage, EventType, InteractionRequiredAuthError, InteractionStatus, InteractionType, type PublicClientApplication } from "@azure/msal-browser";
import { MsalProvider, useIsAuthenticated, useMsal } from "@azure/msal-react";
import { Alert, Button, Center, Loader, Stack, Text } from "@mantine/core";
import { IconAlertCircle, IconRefresh } from "@tabler/icons-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AuthContext, type AuthContextValue } from "./AuthContext";
import { config } from "@/config";
import { loginRequest } from "./msal";

export function AuthProvider({ msal, children }: { msal: PublicClientApplication; children: ReactNode }) {
  return (
    <MsalProvider instance={msal}>
      <MsalGate>{children}</MsalGate>
    </MsalProvider>
  );
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Sign-in did not complete.";
}

/**
 * True when a silent token request failed in a way only a visit to Entra ID can fix.
 *
 * A refresh token lasts 24 hours. After that MSAL renews through a hidden iframe, and when
 * Entra ID cannot answer inside it (session ended, third-party cookies blocked, a sign-in page
 * that refuses to be framed) MSAL reports only "timed_out", not an interaction-required error.
 */
function needsInteraction(error: unknown): boolean {
  if (error instanceof InteractionRequiredAuthError) return true;
  // Offline, a redirect would only replace the app with the browser's error page.
  return error instanceof AuthError && error.errorCode === BrowserAuthErrorCodes.timedOut && navigator.onLine;
}

/**
 * Signs the user in without a click: an unauthenticated visit goes straight to Entra ID.
 * A failed or cancelled sign-in stops there and offers "Try again", so it never loops.
 */
function MsalGate({ children }: { children: ReactNode }) {
  const { instance, accounts, inProgress } = useMsal();
  const isAuthenticated = useIsAuthenticated();
  const account = instance.getActiveAccount() ?? accounts[0];
  const [loginError, setLoginError] = useState<string | null>(null);
  // StrictMode runs effects twice; only one interaction may be started.
  const redirecting = useRef(false);

  // Errors from the redirect response arrive only as an event (MsalProvider swallows them;
  // MSAL v5 reports a failed sign-in as a failed redirect token request).
  // This effect runs before MsalProvider's, so it is subscribed before the response is handled.
  useEffect(() => {
    const id = instance.addEventCallback((event: EventMessage) => {
      if (event.eventType === EventType.ACQUIRE_TOKEN_FAILURE && event.interactionType === InteractionType.Redirect) {
        setLoginError(messageOf(event.error));
      }
    });
    return () => {
      if (id) instance.removeEventCallback(id);
    };
  }, [instance]);

  useEffect(() => {
    if (isAuthenticated || loginError || inProgress !== InteractionStatus.None || redirecting.current) return;
    redirecting.current = true;
    instance.loginRedirect(loginRequest()).catch((error: unknown) => {
      redirecting.current = false;
      setLoginError(messageOf(error));
    });
  }, [instance, inProgress, isAuthenticated, loginError]);

  const getToken = useCallback(
    async (scopes: string[], redirectIfNeeded: boolean) => {
      const active = instance.getActiveAccount() ?? instance.getAllAccounts()[0];
      if (!active) throw new Error("Not signed in");
      try {
        const result = await instance.acquireTokenSilent({ scopes, account: active });
        return result.accessToken;
      } catch (error) {
        if (redirectIfNeeded && needsInteraction(error)) {
          // Consent, MFA or a fresh sign-in needed: hand over to Entra ID. The page navigates away.
          await instance.acquireTokenRedirect({ scopes, account: active });
        }
        throw error;
      }
    },
    [instance],
  );
  const getAgentToken = useCallback(() => getToken(config.msal.agentScopes, true), [getToken]);
  // No redirect for our own API: a problem there must not take the user out of a working chat.
  // Projects and people search show the error instead.
  const getApiToken = useCallback(() => getToken(config.msal.apiScopes, false), [getToken]);
  // Nor for the MCP server: the catalog's Test panel explains a missing consent instead.
  const getMcpToken = useCallback(
    async () => (config.msal.mcpScopes.length > 0 ? getToken(config.msal.mcpScopes, false) : undefined),
    [getToken],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: { name: account?.name ?? account?.username ?? "Signed in", username: account?.username, id: account?.localAccountId },
      getAgentToken,
      getApiToken,
      getMcpToken,
      signOut: () => void instance.logoutRedirect({ account }),
    }),
    [account, getAgentToken, getApiToken, getMcpToken, instance],
  );

  if (isAuthenticated) return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;

  if (loginError) {
    return (
      <Center h="100vh" p="md">
        <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="Sign-in didn't complete" maw={480}>
          <Stack gap="xs" align="flex-start">
            <Text size="sm" style={{ wordBreak: "break-word" }}>
              {loginError}
            </Text>
            <Button size="xs" variant="light" color="red" leftSection={<IconRefresh size={14} />}
              onClick={() => setLoginError(null)}>
              Try again
            </Button>
          </Stack>
        </Alert>
      </Center>
    );
  }

  return (
    <Center h="100vh">
      <Stack align="center" gap="sm">
        <Loader />
        <Text size="sm" c="dimmed">
          Signing you in…
        </Text>
      </Stack>
    </Center>
  );
}
