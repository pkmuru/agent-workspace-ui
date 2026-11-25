import { type EventMessage, EventType, InteractionStatus, InteractionType, type PublicClientApplication } from "@azure/msal-browser";
import { MantineProvider } from "@mantine/core";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const msalState = vi.hoisted(() => ({
  inProgress: "none" as string,
  authenticated: false,
}));

vi.mock("@/config", () => ({ config: { msal: { apiScopes: ["api://test/access_as_user"] } } }));
vi.mock("@azure/msal-react", () => ({
  MsalProvider: ({ children }: { children: React.ReactNode }) => children,
  useIsAuthenticated: () => msalState.authenticated,
  useMsal: () => ({ instance: fakeInstance, accounts: msalState.authenticated ? [account] : [], inProgress: msalState.inProgress }),
}));

const account = { name: "Anna Keller", username: "anna.keller@example.com" };
let listeners: ((event: EventMessage) => void)[] = [];
const fakeInstance = {
  loginRedirect: vi.fn(async () => {}),
  getActiveAccount: () => (msalState.authenticated ? account : null),
  getAllAccounts: () => (msalState.authenticated ? [account] : []),
  addEventCallback: (cb: (event: EventMessage) => void) => {
    listeners.push(cb);
    return `cb-${listeners.length}`;
  },
  removeEventCallback: vi.fn(),
};

const { AuthProvider } = await import("./AuthProvider");

function renderGate() {
  return render(
    <StrictMode>
      <MantineProvider>
        <AuthProvider msal={fakeInstance as unknown as PublicClientApplication}>
          <p>App content</p>
        </AuthProvider>
      </MantineProvider>
    </StrictMode>,
  );
}

beforeEach(() => {
  msalState.inProgress = InteractionStatus.None;
  msalState.authenticated = false;
  listeners = [];
  fakeInstance.loginRedirect.mockReset().mockResolvedValue(undefined);
});

describe("AuthProvider: automatic sign-in", () => {
  it("redirects to Entra once, without a sign-in button", () => {
    renderGate();
    expect(fakeInstance.loginRedirect).toHaveBeenCalledTimes(1);
    expect(fakeInstance.loginRedirect).toHaveBeenCalledWith({ scopes: ["api://test/access_as_user"] });
    expect(screen.getByText("Signing you in…")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("does not redirect while MSAL is still handling a response", () => {
    msalState.inProgress = InteractionStatus.HandleRedirect;
    renderGate();
    expect(fakeInstance.loginRedirect).not.toHaveBeenCalled();
    expect(screen.getByText("Signing you in…")).toBeInTheDocument();
  });

  it("renders the app when signed in", () => {
    msalState.authenticated = true;
    renderGate();
    expect(screen.getByText("App content")).toBeInTheDocument();
    expect(fakeInstance.loginRedirect).not.toHaveBeenCalled();
  });

  it("stops on a failed sign-in and redirects again only on \"Try again\"", async () => {
    fakeInstance.loginRedirect.mockRejectedValueOnce(new Error("user_cancelled: User cancelled the flow."));
    renderGate();
    expect(await screen.findByText("Sign-in didn't complete")).toBeInTheDocument();
    expect(screen.getByText(/User cancelled the flow/)).toBeInTheDocument();
    expect(fakeInstance.loginRedirect).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(fakeInstance.loginRedirect).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Signing you in…")).toBeInTheDocument();
  });

  it("shows a failure reported by the redirect response instead of redirecting again", async () => {
    msalState.inProgress = InteractionStatus.HandleRedirect;
    const { rerender } = renderGate();
    act(() => {
      for (const listener of listeners) {
        listener({
          eventType: EventType.ACQUIRE_TOKEN_FAILURE,
          interactionType: InteractionType.Redirect,
          error: new Error("access_denied"),
          payload: null,
          timestamp: 0,
          correlationId: "c-1",
        });
      }
    });
    msalState.inProgress = InteractionStatus.None;
    rerender(
      <StrictMode>
        <MantineProvider>
          <AuthProvider msal={fakeInstance as unknown as PublicClientApplication}>
            <p>App content</p>
          </AuthProvider>
        </MantineProvider>
      </StrictMode>,
    );
    expect(screen.getByText("access_denied")).toBeInTheDocument();
    expect(fakeInstance.loginRedirect).not.toHaveBeenCalled();
  });
});
