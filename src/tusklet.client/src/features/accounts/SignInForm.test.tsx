import { cleanup, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test.each([
  { demoEnabled: true, path: "/", showsHint: true },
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
