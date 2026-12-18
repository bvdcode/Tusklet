import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";
import type { CreateTaskInput } from "./tasksApi";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function serveWorkspace(defaultTaskListId: string) {
  const request = vi.fn((url: string, options?: RequestInit) => {
    switch (url) {
      case "/api/auth/session":
        return Response.json({
          requestToken: "test",
          user: {
            id: "owner",
            username: "alex",
            preferences: { defaultTaskListId },
          },
        });
      case "/api/tasks/lists":
        return Response.json([
          { id: "owner", name: "Inbox", isInbox: true },
          { id: "main", name: "Main" },
          { id: "work", name: "Work" },
          { id: "shared", name: "Family", isShared: true },
          { id: "joined", name: "Team", isMember: true },
        ]);
      case "/api/tasks":
      case "/api/tasks?listId=work":
        return options?.method === "POST"
          ? Response.json({}, { status: 201 })
          : Response.json([]);
      case "/api/auth/preferences/defaultTaskListId":
        return new Response(null, { status: 204 });
      case "/api/auth/mcp":
        return Response.json({ enabled: false });
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
  vi.stubGlobal("fetch", request);
  return request;
}

test("sets and clears the default in the profile using only private lists", async () => {
  const request = serveWorkspace("");
  renderApp("/profile");
  const select = await screen.findByRole("combobox", { name: "Default list" });
  expect(select.textContent).toBe("No list");
  fireEvent.mouseDown(select);
  const menu = within(await screen.findByRole("listbox"));
  expect(
    menu.getAllByRole("option").map((option) => option.textContent),
  ).toEqual(["No list", "Main", "Work"]);
  fireEvent.click(menu.getByRole("option", { name: "Main" }));
  await waitFor(() => expect(select.textContent).toBe("Main"));
  fireEvent.mouseDown(select);
  fireEvent.click(await screen.findByRole("option", { name: "No list" }));
  await waitFor(() => expect(select.textContent).toBe("No list"));
  expect(
    request.mock.calls
      .filter(([url]) => url.startsWith("/api/auth/preferences/"))
      .map(([url, options]) => [url, options?.body]),
  ).toEqual([
    [
      "/api/auth/preferences/defaultTaskListId",
      JSON.stringify({ value: "main" }),
    ],
    ["/api/auth/preferences/defaultTaskListId", JSON.stringify({ value: "" })],
  ]);
});

test.each([
  ["/tasks", "main", "main", "main"],
  ["/tasks", "main", "main", "owner"],
  ["/tasks", "main", "main", "shared"],
  ["/tasks", "deleted", "owner", "owner"],
  ["/tasks", "shared", "owner", "owner"],
  ["/tasks?list=work", "main", null, "work"],
])(
  "creates from %s with preference %s, suggested %s and destination %s",
  async (route, preference, suggested, target) => {
    const request = serveWorkspace(preference);
    renderApp(route);
    await screen.findByText("No tasks yet.");
    fireEvent.click(screen.getAllByRole("button", { name: "New task" })[0]);
    const dialog = within(
      await screen.findByRole("dialog", { name: "New task" }),
    );
    const picker = dialog.queryByRole<HTMLSelectElement>("combobox", {
      name: "Task list",
    });
    if (suggested === null) {
      expect(picker).toBeNull();
    } else {
      expect(picker?.value).toBe(suggested);
      if (picker && target !== suggested) {
        fireEvent.change(picker, { target: { value: target } });
      }
    }
    fireEvent.change(dialog.getByRole("textbox", { name: "Title" }), {
      target: { value: "New item" },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Create" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New task" })).toBeNull(),
    );
    const create = request.mock.calls.find(
      ([url, options]) => url === "/api/tasks" && options?.method === "POST",
    );
    const input: CreateTaskInput = JSON.parse(String(create?.[1]?.body));
    expect(input.listId).toBe(target);
  },
);
