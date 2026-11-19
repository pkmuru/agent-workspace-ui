import {
  type AccountInfo,
  type AuthenticationResult,
  BrowserCacheLocation,
  type EventMessage,
  EventType,
  LogLevel,
  PublicClientApplication,
} from "@azure/msal-browser";
import { config } from "@/config";

export const loginScopes = () => config.msal.apiScopes;

function accountFromEvent(event: EventMessage): AccountInfo | undefined {
  const payload = event.payload as AccountInfo | AuthenticationResult | null;
  if (!payload) return undefined;
  if ("homeAccountId" in payload) return payload; // v5: LOGIN_SUCCESS carries the account
  return payload.account ?? undefined; // ACQUIRE_TOKEN_SUCCESS carries a result
}

/** Creates and initialises the MSAL client. Call once, before rendering. */
export async function createMsal(): Promise<PublicClientApplication> {
  const msal = new PublicClientApplication({
    auth: {
      clientId: config.msal.clientId,
      authority: `https://login.microsoftonline.com/${config.msal.tenantId}`,
      redirectUri: config.msal.redirectUri,
      postLogoutRedirectUri: config.msal.postLogoutRedirectUri,
    },
    cache: {
      cacheLocation:
        config.msal.cacheLocation === "localStorage" ? BrowserCacheLocation.LocalStorage : BrowserCacheLocation.SessionStorage,
    },
    system: {
      loggerOptions: {
        logLevel: LogLevel.Warning,
        piiLoggingEnabled: false,
        loggerCallback: (level, message) => {
          if (level === LogLevel.Error) console.error(message);
          else if (level === LogLevel.Warning) console.warn(message);
        },
      },
    },
  });
  await msal.initialize();

  if (!msal.getActiveAccount()) {
    const [first] = msal.getAllAccounts();
    if (first) msal.setActiveAccount(first);
  }
  msal.addEventCallback((event) => {
    if (event.eventType === EventType.LOGIN_SUCCESS || event.eventType === EventType.ACQUIRE_TOKEN_SUCCESS) {
      const account = accountFromEvent(event);
      if (account) msal.setActiveAccount(account);
    }
  });
  return msal;
}
