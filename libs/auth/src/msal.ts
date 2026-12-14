import {
  type AccountInfo,
  type AuthenticationResult,
  BrowserCacheLocation,
  type EventMessage,
  EventType,
  LogLevel,
  PublicClientApplication,
} from "@azure/msal-browser";
import type { Logger } from "@staat-app/logging/logger";

export interface MsalSettings {
  /** Application (client) id of the app's SPA app registration. */
  clientId: string;
  /** Directory (tenant) id. */
  tenantId: string;
  /**
   * The app's MSAL redirect bridge page (redirect.html, which calls `broadcastResponseToMainFrame()`),
   * registered on the app registration as a "Single-page application" redirect URI.
   */
  redirectUri: string;
  /** Where MSAL's warnings and errors go. */
  logger: Logger;
}

function accountFromEvent(event: EventMessage): AccountInfo | undefined {
  const payload = event.payload as AccountInfo | AuthenticationResult | null;
  if (!payload) return undefined;
  if ("homeAccountId" in payload) return payload; // v5: LOGIN_SUCCESS carries the account
  return payload.account ?? undefined; // ACQUIRE_TOKEN_SUCCESS carries a result
}

/** Creates and initialises the MSAL client. Call once, before rendering. */
export async function createMsal(settings: MsalSettings): Promise<PublicClientApplication> {
  const { logger } = settings;
  const msal = new PublicClientApplication({
    auth: {
      clientId: settings.clientId,
      authority: `https://login.microsoftonline.com/${settings.tenantId}`,
      redirectUri: settings.redirectUri,
      postLogoutRedirectUri: window.location.origin,
    },
    cache: { cacheLocation: BrowserCacheLocation.SessionStorage },
    system: {
      loggerOptions: {
        logLevel: LogLevel.Warning,
        piiLoggingEnabled: false,
        loggerCallback: (level, message) => {
          if (level === LogLevel.Error) logger.error(message);
          else if (level === LogLevel.Warning) logger.warn(message);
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
