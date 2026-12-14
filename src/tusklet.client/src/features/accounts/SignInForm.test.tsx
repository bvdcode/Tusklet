import { cleanup, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

test.each([
  { demoEnabled: true, path: "/", showsHint: true },
  { demoEnabled: true, path: "/?demo=false", showsHint: true },
  { demoEnabled: false, path: "/?demo=true", showsHint: false },
  { demoEnabled: false, path: "/", showsHint: false },
  { demoEnabled: true, path: "/invite/Abcd1234", showsHint: true },
  {
    demoEnabled: true,
    path: "/profile?view=security#sessions",
    showsHint: true,
  },
])(
  "shows demo account instructions based on the instance ($path, demo=$demoEnabled)",
  async ({ demoEnabled, path, showsHint }) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          setupRequired: false,
          openIdEnabled: false,
          disablePasswordSignIn: false,
          demoEnabled,
          user: null,
          requestToken: "test-csrf",
        }),
      ),
    );

    renderApp(path);

    const heading = await screen.findByRole("heading", { name: "Sign in" });
    const hint = screen.queryByText(/^This is the Tusklet demo\./);
    expect(Boolean(hint)).toBe(showsHint);
    if (hint) {
      expect(heading.nextElementSibling).toBe(hint);
      expect(
        screen
          .getByRole("textbox", { name: /Username/ })
          .closest("form")
          ?.getAttribute("aria-describedby"),
      ).toBe(hint.id);
    }
  },
);

test("the demo link opens a guest workspace and reuses it in the same tab", async () => {
  const session = {
    demoEnabled: true,
    setupRequired: false,
    disablePasswordSignIn: false,
    requestToken: "test-csrf",
  };
  const signIn = vi.fn();
  let signedIn = false;
  vi.stubGlobal("fetch", (url: string, options?: RequestInit) => {
    switch (url) {
      case "/api/auth/session":
        return Response.json({
          ...session,
          user: signedIn ? { id: "guest", username: "guest" } : null,
        });
      case "/api/auth/login":
        signIn(options);
        signedIn = true;
        return new Response(null, { status: 204 });
      case "/api/tasks":
      case "/api/tasks/lists":
        return Response.json([]);
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });

  async function visit() {
    const page = renderApp("/?demo=true");
    await screen.findByRole("heading", { name: "Tasks" });
    page.unmount();
  }

  await visit();
  expect(signIn).toHaveBeenCalledTimes(1);
  expect(signIn).toHaveBeenCalledWith({
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": "test-csrf",
    },
    body: expect.stringContaining('"username":"demo-'),
  });
  await visit();
  expect(signIn).toHaveBeenCalledTimes(1);

  signedIn = false;
  await visit();
  expect(signIn).toHaveBeenCalledTimes(2);
  expect(signIn.mock.calls[1]).toEqual(signIn.mock.calls[0]);
});

test("a failed automatic demo sign-in leaves the form available without retrying", async () => {
  const login = vi.fn(() => new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", (url: string) =>
    url === "/api/auth/login"
      ? login()
      : Response.json({
          demoEnabled: true,
          user: null,
          requestToken: "test-csrf",
        }),
  );

  renderApp("/?demo=true");

  await screen.findByRole("alert");
  expect(screen.getByRole("button", { name: "Sign in" })).toHaveProperty(
    "disabled",
    false,
  );
  expect(login).toHaveBeenCalledTimes(1);
});
