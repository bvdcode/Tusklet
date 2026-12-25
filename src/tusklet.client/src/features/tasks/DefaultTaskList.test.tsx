import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";
import { getShortcutDate } from "./taskDueDate";
import type { CreateTaskInput } from "./tasksApi";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function serveWorkspace(defaultTaskListId: string, sharedOnly = false) {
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
        return Response.json(
          [
            { id: "owner", name: "Inbox", taskCount: 2 },
            { id: "main", name: "Main" },
            { id: "work", name: "Work" },
            { id: "shared", name: "Family", isShared: true },
            { id: "joined", name: "Team", isMember: true },
          ]
            .filter((list) => !sharedOnly || list.isShared || list.isMember)
            .map((list) => ({ openTaskCount: 0, ...list })),
        );
      case "/api/tasks":
      case "/api/tasks?listId=owner":
      case "/api/tasks?listId=work":
        return options?.method === "POST"
          ? Response.json({ listId: "owner" }, { status: 201 })
          : Response.json([]);
      case "/api/tasks/lists/owner?moveToListId=main":
      case "/api/auth/preferences/defaultTaskListId":
      case "/api/auth/preferences/taskDueDate.main":
      case "/api/auth/preferences/taskDueDate.work":
      case "/api/auth/preferences/taskDueDate.owner":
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
  expect(select.textContent).toBe("Auto");
  fireEvent.mouseDown(select);
  const menu = within(await screen.findByRole("listbox"));
  expect(
    menu.getAllByRole("option").map((option) => option.textContent),
  ).toEqual(["Auto", "Inbox", "Main", "Work"]);
  fireEvent.click(menu.getByRole("option", { name: "Main" }));
  await waitFor(() => expect(select.textContent).toBe("Main"));
  fireEvent.mouseDown(select);
  fireEvent.click(await screen.findByRole("option", { name: "Auto" }));
  await waitFor(() => expect(select.textContent).toBe("Auto"));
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

test("remembers a week and no due date independently for each list", async () => {
  const request = serveWorkspace("main");
  renderApp("/tasks");
  await screen.findByText("No tasks yet.");
  function open() {
    fireEvent.click(screen.getAllByRole("button", { name: "New task" })[0]);
    return within(screen.getByRole("dialog", { name: "New task" }));
  }
  const first = open();
  const dueDate = first.getByLabelText<HTMLInputElement>("Due date");
  const list = first.getByRole("combobox", { name: "Task list" });
  const week = first.getByRole("button", { name: "Week" });
  const none = first.getByRole("button", { name: "No due date" });
  fireEvent.click(week);
  const nextWeek = getShortcutDate(
    "week",
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  expect(dueDate.value).toBe(nextWeek);
  fireEvent.change(list, { target: { value: "work" } });
  expect(dueDate.value).toBe("");
  fireEvent.click(week);
  fireEvent.click(none);
  expect(dueDate.value).toBe("");
  fireEvent.click(first.getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "New task" })).toBeNull(),
  );

  const reopened = open();
  const reopenedDate = reopened.getByLabelText<HTMLInputElement>("Due date");
  expect(reopenedDate.value).toBe(nextWeek);
  fireEvent.change(reopened.getByRole("combobox", { name: "Task list" }), {
    target: { value: "work" },
  });
  expect(reopenedDate.value).toBe("");
  expect(
    reopened
      .getByRole("button", { name: "No due date" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  const writes = request.mock.calls.filter(([path]) =>
    path.includes("/preferences/taskDueDate."),
  );
  expect(
    writes.map(([path, init]) => [path.split(".").at(-1), init?.body]),
  ).toEqual([
    ["main", JSON.stringify({ value: "week" })],
    ["work", JSON.stringify({ value: "week" })],
    ["work", JSON.stringify({ value: "none" })],
  ]);
});

test("stores an explicit choice against the list returned for automatic creation", async () => {
  const request = serveWorkspace("", true);
  renderApp("/tasks");
  await screen.findByText("No tasks yet.");
  fireEvent.click(screen.getAllByRole("button", { name: "New task" })[0]);
  const dialog = within(
    await screen.findByRole("dialog", { name: "New task" }),
  );
  fireEvent.change(dialog.getByRole("textbox", { name: "Title" }), {
    target: { value: "First task" },
  });
  fireEvent.change(dialog.getByLabelText("Due date"), {
    target: { value: "2027-01-15" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Create" }));
  await waitFor(() => {
    expect(request).toHaveBeenCalledWith(
      "/api/auth/preferences/taskDueDate.owner",
      expect.objectContaining({
        body: JSON.stringify({ value: "2027-01-15" }),
      }),
    );
  });
});

test("offers the existing Inbox for management and moves its tasks to a real list on deletion", async () => {
  const request = serveWorkspace("main");
  renderApp("/tasks?list=owner");
  fireEvent.click(await screen.findByRole("button", { name: "Task lists" }));
  const panel = within(
    await screen.findByRole("dialog", { name: "Task lists" }),
  );
  const inbox = panel.getByRole("button", { name: "Inbox", pressed: true });
  expect(
    panel.getByRole("button", { name: "All tasks", pressed: false }),
  ).toBeTruthy();
  fireEvent.contextMenu(inbox, { clientX: 80, clientY: 80 });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
  const dialog = within(
    await screen.findByRole("dialog", { name: "Delete “Inbox”?" }),
  );
  const confirm = dialog.getByRole<HTMLButtonElement>("button", {
    name: "Delete",
  });
  expect(confirm.disabled).toBe(true);
  fireEvent.mouseDown(dialog.getByRole("combobox", { name: "Move tasks to" }));
  const menu = within(await screen.findByRole("listbox"));
  expect(
    menu.getAllByRole("option").map((option) => option.textContent),
  ).toEqual(["Main", "Work", "Family"]);
  fireEvent.click(menu.getByRole("option", { name: "Main" }));
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(
      request.mock.calls.some(
        ([url, options]) =>
          url === "/api/tasks/lists/owner?moveToListId=main" &&
          options?.method === "DELETE",
      ),
    ).toBe(true),
  );
});

test.each([
  ["/tasks", "main", "main", "main"],
  ["/tasks", "shared", "", null, true],
  ["/tasks", "main", "main", "owner"],
  ["/tasks", "main", "main", "shared"],
  ["/tasks", "deleted", "owner", "owner"],
  ["/tasks", "shared", "owner", "owner"],
  ["/tasks?list=work", "main", null, "work"],
  ["/tasks?list=owner", "main", null, "owner"],
])(
  "creates from %s with preference %s, suggested %s and destination %s",
  async (route, preference, suggested, target, sharedOnly = false) => {
    const request = serveWorkspace(preference, sharedOnly);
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
      if (picker && target !== null && target !== suggested) {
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
