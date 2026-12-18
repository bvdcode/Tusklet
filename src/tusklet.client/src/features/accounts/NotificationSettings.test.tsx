import {
  cleanup,
  fireEvent,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("enables task notifications by default and saves each preference independently", async () => {
  const session = {
    requestToken: "test-csrf",
    user: { id: "member", username: "Alex", preferences: {} },
  };
  const fetch = vi.fn((url: string) => {
    if (url === "/api/tasks/lists") {
      return Promise.resolve(Response.json([]));
    }
    if (url.startsWith("/api/auth/preferences/")) {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.resolve(
      Response.json(url === "/api/auth/session" ? session : {}),
    );
  });
  vi.stubGlobal("fetch", fetch);
  renderApp("/profile");

  const section = within(
    await screen.findByRole("region", { name: "Notifications" }),
  );
  const additions = section.getByRole<HTMLInputElement>("switch", {
    name: "New tasks in shared lists",
  });
  const completions = section.getByRole<HTMLInputElement>("switch", {
    name: "Task completion",
  });
  expect(additions.checked).toBe(true);
  expect(completions.checked).toBe(true);

  fireEvent.click(additions);
  expect(additions.checked).toBe(false);
  expect(completions.checked).toBe(true);
  fireEvent.click(completions);
  await waitFor(() => {
    expect(fetch).toHaveBeenCalledWith(
      "/api/auth/preferences/sharedTaskAddedNotifications",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ value: "off" }),
      }),
    );
    expect(fetch).toHaveBeenCalledWith(
      "/api/auth/preferences/taskCompletedNotifications",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ value: "off" }),
      }),
    );
  });
});
