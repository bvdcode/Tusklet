import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "./test/renderApp";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("creates the initial admin and shows the workspace", async () => {
  const fetchSession = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        setupRequired: true,
        openIdEnabled: false,
        user: null,
        requestToken: "test-csrf",
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(
      Response.json({
        setupRequired: false,
        openIdEnabled: false,
        user: {
          id: "admin-id",
          username: "admin",
          isAdmin: true,
          openIdLinked: false,
          pictureUrl: null,
        },
        requestToken: "signed-in-csrf",
      }),
    )
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal("fetch", fetchSession);

  renderApp();

  expect(
    await screen.findByRole("heading", { name: "Create your admin account" }),
  ).toBeTruthy();
  expect(screen.queryByText("Organize the inbox")).toBeNull();
  fireEvent.change(screen.getByLabelText("Username", { exact: false }), {
    target: { value: "admin" },
  });
  fireEvent.change(screen.getByLabelText("Password", { exact: false }), {
    target: { value: "sample-test-password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));

  expect(await screen.findByRole("heading", { name: "Tasks" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Account menu" })).toBeTruthy();
  expect(fetchSession).toHaveBeenNthCalledWith(2, "/api/auth/setup", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": "test-csrf",
    },
    body: JSON.stringify({
      username: "admin",
      password: "sample-test-password",
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  });
  fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
  const development = await screen.findByRole("menuitem", { name: "dev" });
  expect(development.getAttribute("href")).toBe(
    "https://github.com/bvdcode/Tusklet/releases",
  );
});

test("can retry loading the sign-in screen", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce(
        Response.json({
          setupRequired: false,
          openIdEnabled: true,
          user: null,
          requestToken: "test-csrf",
        }),
      ),
  );

  renderApp();

  expect(await screen.findByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy(),
  );
  expect(
    screen.getByRole("button", { name: "Sign in with OpenID" }),
  ).toBeTruthy();
});

test("reports a rejected preference change without a page alert", async () => {
  const fetchPreference = vi.fn((url: string) => {
    if (url === "/api/tasks/lists") {
      return Promise.resolve(Response.json([]));
    }
    if (url === "/api/auth/preferences/dueTodayReminders") {
      return Promise.resolve(new Response(null, { status: 400 }));
    }
    return Promise.resolve(
      Response.json({
        requestToken: "test-csrf",
        user: {
          id: "admin-id",
          username: "admin",
          preferences: { dueTodayReminders: "off" },
        },
      }),
    );
  });
  vi.stubGlobal("fetch", fetchPreference);

  renderApp("/profile");
  const setting = await screen.findByRole("switch", { name: "Due today" });
  expect(setting).toHaveProperty("checked", false);
  fireEvent.click(setting);
  expect(setting).toHaveProperty("checked", true);

  const notification = await screen.findByText(
    /Could not save your preferences.*HTTP 400/,
  );
  expect(screen.getByRole("main").contains(notification)).toBe(false);
  await waitFor(() => expect(setting).toHaveProperty("checked", false));
});

test("keeps the login layout hidden until the session is known", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => {})),
  );

  renderApp("/profile");

  expect(screen.getByRole("progressbar", { name: "Loading" })).toBeTruthy();
  expect(screen.queryByText("Tusklet")).toBeNull();
  expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
});

test("locks both sign-in actions during an OpenID redirect and unlocks on return", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        setupRequired: false,
        openIdEnabled: true,
        user: null,
        requestToken: "test-csrf",
      }),
    ),
  );
  renderApp();

  const openId = await screen.findByRole<HTMLButtonElement>("button", {
    name: "Sign in with OpenID",
  });
  const password = screen.getByRole<HTMLButtonElement>("button", {
    name: "Sign in",
  });
  const form = openId.form;
  if (form === null) {
    throw new Error("OpenID form was not found.");
  }
  expect(form.getAttribute("action")).toBe("/api/auth/openid/login");
  fireEvent.submit(form);
  expect(openId.disabled).toBe(true);
  expect(password.disabled).toBe(true);

  fireEvent(window, new Event("pageshow"));
  expect(openId.disabled).toBe(false);
  expect(password.disabled).toBe(false);
});

test("opens profile and administration from the account menu", async () => {
  vi.stubEnv("VITE_APP_VERSION", "0.1.40");
  const session = {
    setupRequired: false,
    openIdEnabled: true,
    user: {
      id: "admin-id",
      username: "admin",
      isAdmin: true,
      openIdLinked: false,
      pictureUrl: null,
    },
    requestToken: "test-csrf",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        url === "/api/admin/openid"
          ? new Response(null, { status: 204 })
          : Response.json(
              url === "/api/tasks/lists" || url === "/api/tasks" ? [] : session,
            ),
      ),
    ),
  );
  renderApp();

  const menu = await screen.findByRole("button", { name: "Account menu" });
  expect(screen.queryByRole("button", { name: "OpenID settings" })).toBeNull();
  fireEvent.click(menu);
  const release = await screen.findByRole("menuitem", { name: "v0.1.40" });
  expect(release.getAttribute("href")).toBe(
    "https://github.com/bvdcode/Tusklet/releases/tag/v0.1.40",
  );
  fireEvent.click(
    await screen.findByRole("menuitem", { name: "Profile settings" }),
  );
  expect(await screen.findByRole("heading", { name: "admin" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Profile" })).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
  fireEvent.click(
    await screen.findByRole("menuitem", { name: "Administration" }),
  );
  expect(await screen.findByLabelText(/^Issuer URL/)).toBeTruthy();
  expect(
    screen.getByRole<HTMLInputElement>("switch", {
      name: "Create accounts on first sign-in",
    }).checked,
  ).toBe(false);
  expect(
    screen.getByRole<HTMLInputElement>("switch", {
      name: "Allow password sign-in",
    }).checked,
  ).toBe(true);
  expect(screen.getByRole("heading", { name: "OpenID Connect" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Administration" })).toBeNull();
});

test.each([true, false])(
  "shows linked OpenID with hasPassword=%s",
  async (hasPassword) => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          url === "/api/tasks/lists"
            ? Response.json([])
            : Response.json({
                setupRequired: false,
                openIdEnabled: true,
                user: {
                  id: "admin-id",
                  username: "admin",
                  isAdmin: true,
                  hasPassword,
                  openIdLinked: true,
                  pictureUrl: null,
                },
                requestToken: "test-csrf",
              }),
        ),
      ),
    );

    renderApp("/profile?openid=linked");

    expect(
      await screen.findByRole("img", { name: "OpenID account linked." }),
    ).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      screen.queryByText("OpenID account linked.", { selector: "p" }),
    ).toBeNull();
    const unlink = screen.queryByRole("button", {
      name: "Unlink OpenID account",
    });
    const change = screen.queryByRole("button", { name: "Change" });
    expect(Boolean(unlink)).toBe(hasPassword);
    expect(Boolean(change)).toBe(hasPassword);
  },
);

test("offers only the provider when password sign-in is disabled", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        setupRequired: false,
        openIdEnabled: true,
        disablePasswordSignIn: true,
        user: null,
        requestToken: "test-csrf",
      }),
    ),
  );

  renderApp("/tasks");

  expect(
    await screen.findByRole("heading", { name: "Sign in to Tusklet" }),
  ).toBeTruthy();
  expect(
    await screen.findByRole("button", { name: "Sign in with OpenID" }),
  ).toBeTruthy();
  expect(screen.queryByLabelText("Username")).toBeNull();
  expect(screen.queryByLabelText("Password")).toBeNull();
});
