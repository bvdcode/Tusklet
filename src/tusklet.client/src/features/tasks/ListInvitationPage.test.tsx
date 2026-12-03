import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("returns to the invitation after sign-in and joins only on confirmation", async () => {
  const token = "a".repeat(64);
  const destination = `/invite/${token}?from=link#join`;
  let signedIn = false;
  let joined = false;
  const fetch = vi.fn((url: string, init?: RequestInit) => {
    switch (url) {
      case "/api/auth/session":
        return Promise.resolve(
          Response.json({
            setupRequired: false,
            openIdEnabled: true,
            requestToken: "request",
            user: signedIn ? { id: "member", username: "alice" } : null,
          }),
        );
      case "/api/auth/login":
        expect(JSON.parse(String(init?.body))).toEqual({
          username: "alice",
          password: "secret",
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        signedIn = true;
        return Promise.resolve(new Response(null, { status: 204 }));
      case `/api/tasks/invitations/${token}`:
        if (init?.method === "POST") {
          joined = true;
          return Promise.resolve(Response.json({ listId: "shopping" }));
        }
        return Promise.resolve(
          Response.json({
            id: "shopping",
            name: "Shopping",
            owner: "alex",
            joined: false,
          }),
        );
      case "/api/tasks/lists":
        return Promise.resolve(
          Response.json([
            {
              id: "shopping",
              name: "Shopping",
              isMember: true,
              isShared: true,
            },
          ]),
        );
      case "/api/tasks?listId=shopping":
      case "/api/tasks":
        return Promise.resolve(Response.json([]));
      default:
        throw new Error(url);
    }
  });
  vi.stubGlobal("fetch", fetch);
  renderApp(destination);
  const provider = await screen.findByRole<HTMLButtonElement>("button", {
    name: "Sign in with OpenID",
  });
  expect(provider.form && new FormData(provider.form).get("returnUrl")).toBe(
    destination,
  );
  fireEvent.change(screen.getByLabelText(/Username/), {
    target: { value: "alice" },
  });
  fireEvent.change(screen.getByLabelText(/Password/), {
    target: { value: "secret" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  const join = await screen.findByRole("button", { name: "Join list" });
  expect(joined).toBe(false);
  fireEvent.click(join);
  await screen.findByRole("button", { name: "Filters" });
  expect(joined).toBe(true);
});
