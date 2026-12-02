import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";
import type { TaskListIcon } from "./taskListIcons";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("closes the list icon picker after saving a choice or confirming the current icon", async () => {
  let icon: TaskListIcon | null = null;
  let finishSave!: (response: Response) => void;
  const save = new Promise<Response>((resolve) => {
    finishSave = resolve;
  });
  const request = vi.fn((url: string, options?: RequestInit) => {
    switch (url) {
      case "/api/auth/session":
        return Response.json({
          requestToken: "test",
          user: { id: "owner", username: "alex" },
        });
      case "/api/tasks/lists":
        return Response.json([{ id: "personal", name: "Personal", icon }]);
      case "/api/tasks/lists/personal/icon": {
        const selection: { icon: TaskListIcon | null } = JSON.parse(
          String(options?.body),
        );
        return save.then((response) => {
          icon = selection.icon;
          return response;
        });
      }
      case "/api/tasks":
        return Response.json([]);
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
  vi.stubGlobal("fetch", request);
  renderApp("/tasks");

  fireEvent.click(await screen.findByRole("button", { name: "Task lists" }));

  async function openPicker() {
    fireEvent.click(
      await screen.findByRole("button", { name: "Actions for “Personal”" }),
    );
    fireEvent.click(await screen.findByRole("menuitem", { name: "Icon…" }));
    return screen.findByRole("dialog", { name: "List icon" });
  }

  const dialog = await openPicker();
  dialog.focus();
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(dialog).getByRole("searchbox", { name: "Search icons" }),
    ),
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Legal" }));
  expect(screen.getByRole("dialog", { name: "List icon" })).toBe(dialog);
  finishSave(new Response(null, { status: 204 }));
  await waitFor(() => expect(dialog.isConnected).toBe(false));

  const reopened = await openPicker();
  expect(document.activeElement).toBe(
    within(reopened).getByRole("searchbox", { name: "Search icons" }),
  );
  const selected = within(reopened).getByRole("button", {
    name: "Legal",
    pressed: true,
  });
  fireEvent.click(selected);
  await waitFor(() => expect(reopened.isConnected).toBe(false));
  expect(
    request.mock.calls.filter(([, options]) => options?.method === "PUT"),
  ).toHaveLength(1);
});
