import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";
import type { TaskItem } from "./tasksApi";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("keeps first-list creation available in filters for an empty account", async () => {
  const request = vi.fn((url: string, options?: RequestInit) => {
    switch (url) {
      case "/api/auth/session":
        return Response.json({
          requestToken: "test",
          user: { id: "owner", username: "alex" },
        });
      case "/api/tasks/lists":
        return Response.json([]);
      case "/api/tasks":
        return options?.method === "POST"
          ? Response.json({ listId: "owner" }, { status: 201 })
          : Response.json([]);
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
  vi.stubGlobal("fetch", request);
  renderApp("/tasks");

  await screen.findByText("No tasks yet.");
  expect(screen.queryByRole("button", { name: "Task lists" })).toBeNull();
  expect(screen.queryByRole("navigation", { name: "Task lists" })).toBeNull();
  fireEvent.click(screen.getAllByRole("button", { name: "New task" })[0]);
  const task = await screen.findByRole("dialog", { name: "New task" });
  expect(
    within(task).queryByRole("combobox", { name: "Task list" }),
  ).toBeNull();
  fireEvent.change(within(task).getByRole("textbox", { name: "Title" }), {
    target: { value: "Read the agenda" },
  });
  fireEvent.click(within(task).getByRole("button", { name: "Create" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "New task" })).toBeNull(),
  );
  expect(
    request.mock.calls.some(
      ([url, options]) =>
        url === "/api/tasks" &&
        options?.method === "POST" &&
        options.body ===
          JSON.stringify({
            listId: null,
            title: "Read the agenda",
            note: null,
            dueDate: null,
            isImportant: false,
          }),
    ),
  ).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: "Filters" }));
  const filters = await screen.findByRole("dialog", { name: "Filters" });
  expect(
    within(filters).queryByRole("combobox", { name: "Task list" }),
  ).toBeNull();
  fireEvent.click(within(filters).getByRole("button", { name: "New list" }));
  expect(await screen.findByRole("dialog", { name: "New list" })).toBeTruthy();
});

test("keeps task details open while another list loads and revalidates the selected task", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  const kept: TaskItem = {
    id: "first-task",
    title: "Review schedule",
    listId: "personal",
    note: null,
    archivedAt: null,
    dueDate: null,
    isImportant: false,
    isCompleted: false,
    completedAt: null,
    completedBy: null,
    progress: null,
    startsAt: null,
    reminderAt: null,
    reminderEnabled: null,
    recurrence: null,
    links: [],
    attachments: [],
    steps: [],
  };
  let finishOther!: () => void;
  const request = vi.fn((url: string) => {
    switch (url) {
      case "/api/auth/session":
        return Response.json({
          requestToken: "test",
          user: { id: "owner", username: "alex" },
        });
      case "/api/tasks/lists":
        return Response.json([
          { id: "personal", name: "Personal", taskCount: 1, openTaskCount: 1 },
          { id: "work", name: "Work", taskCount: 1, openTaskCount: 1 },
        ]);
      case "/api/auth/preferences/taskListId":
        return new Response(null, { status: 204 });
      case "/api/tasks?listId=personal":
        return Response.json([kept]);
      case "/api/tasks?listId=work":
        return new Promise<Response>((resolve) => {
          finishOther = () =>
            resolve(
              Response.json([
                {
                  ...kept,
                  id: "second-task",
                  title: "Check figures",
                  listId: "work",
                },
              ]),
            );
        });
      case "/api/tasks?taskId=first-task":
        return Response.json([{ ...kept, title: "Updated schedule" }]);
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
  vi.stubGlobal("fetch", request);
  renderApp("/tasks?list=personal");

  fireEvent.click(await screen.findByRole("button", { name: kept.title }));
  const details = await screen.findByRole("complementary", {
    name: kept.title,
  });
  expect(request.mock.calls.flat()).not.toContain(
    "/api/tasks?taskId=first-task",
  );
  fireEvent.click(screen.getByRole("button", { name: "Task lists" }));
  const lists = await screen.findByRole("dialog", { name: "Task lists" });
  fireEvent.click(within(lists).getByRole("button", { name: "Work 1" }));
  await waitFor(() =>
    expect(request.mock.calls.flat()).toContain("/api/tasks?listId=work"),
  );
  await screen.findByRole("region", { name: "Tasks", busy: true });
  expect(screen.getByRole("complementary", { name: kept.title })).toBe(details);

  finishOther();
  const otherRow = await screen.findByRole("button", { name: "Check figures" });
  expect(
    await screen.findByRole("complementary", { name: "Updated schedule" }),
  ).toBe(details);
  expect(screen.queryByRole("button", { name: kept.title })).toBeNull();
  fireEvent.keyDown(document, { key: "Delete", code: "Delete" });
  const confirm = await screen.findByRole("dialog", { name: "Delete task?" });
  expect(confirm.textContent).toContain("Updated schedule");
  fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(confirm.isConnected).toBe(false));
  fireEvent.click(otherRow);
  await screen.findByRole("complementary", { name: "Check figures" });
  fireEvent.click(otherRow);
  await waitFor(() => expect(screen.queryByRole("complementary")).toBeNull());
  expect(otherRow.isConnected).toBe(true);
});

test("manages and selects lists in the workspace popover", async () => {
  let name = "Personal";
  const request = vi.fn((url: string, options?: RequestInit) => {
    switch (url) {
      case "/api/auth/session":
        return Promise.resolve(
          Response.json({
            requestToken: "test",
            user: { id: "owner", username: "alex" },
          }),
        );
      case "/api/tasks/lists":
        return Promise.resolve(
          Response.json([
            {
              id: "personal",
              name,
              taskCount: 7,
              openTaskCount: 3,
            },
            { id: "empty", name: "Empty list", taskCount: 0, openTaskCount: 0 },
          ]),
        );
      case "/api/tasks/lists/personal": {
        const payload: { name: string } = JSON.parse(String(options?.body));
        name = payload.name;
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      case "/api/tasks?listId=personal":
      case "/api/tasks?listId=empty":
        return Promise.resolve(Response.json([]));
      case "/api/auth/preferences/taskListId":
        return new Response(null, { status: 204 });
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
  vi.stubGlobal("fetch", request);
  renderApp("/tasks?list=personal");

  const trigger = await screen.findByRole("button", { name: "Task lists" });
  fireEvent.click(trigger);
  const panel = await screen.findByRole("dialog", { name: "Task lists" });
  const personal = await within(panel).findByRole("button", {
    name: "Personal 3",
  });
  expect(personal.getAttribute("aria-pressed")).toBe("true");
  fireEvent.doubleClick(personal);
  const editor = within(panel).getByRole("textbox", { name: "List name" });
  expect(document.activeElement).toBe(editor);
  fireEvent.change(editor, { target: { value: "Discard" } });
  fireEvent.keyDown(editor, { key: "Escape" });
  const restored = within(panel).getByRole("button", { name: "Personal 3" });
  expect(document.activeElement).toBe(restored);
  expect(name).toBe("Personal");

  fireEvent.contextMenu(restored, { clientX: 80, clientY: 80 });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Rename" }));
  const rename = await within(panel).findByRole("textbox", {
    name: "List name",
  });
  expect(screen.queryByRole("dialog", { name: "Rename" })).toBeNull();
  fireEvent.change(rename, { target: { value: "  Home  " } });
  fireEvent.keyDown(rename, { key: "Enter" });
  await within(panel).findByRole("button", { name: "Home 3" });
  expect(name).toBe("Home");

  const empty = within(panel).getByRole("button", { name: "Empty list" });
  expect(
    within(panel).getByRole("button", { name: "All tasks 3" }),
  ).toBeTruthy();
  expect(
    fireEvent.keyDown(panel, {
      ctrlKey: true,
      shiftKey: true,
      code: "KeyN",
      key: "N",
    }),
  ).toBe(false);
  const create = await screen.findByRole("dialog", { name: "New list" });
  fireEvent.click(within(create).getByRole("button", { name: "Cancel" }));
  await screen.findByRole("dialog", { name: "Task lists" });
  fireEvent.click(empty);
  await waitFor(() =>
    expect(trigger.getAttribute("aria-expanded")).toBe("false"),
  );
  await waitFor(() =>
    expect(
      request.mock.calls.some(([url]) => url === "/api/tasks?listId=empty"),
    ).toBe(true),
  );

  fireEvent.click(await screen.findByRole("button", { name: "Filters" }));
  const selectorLabel = { name: "Task list" };
  const selector = await screen.findByRole("combobox", selectorLabel);
  await within(selector).findByText("Empty list");
  fireEvent.mouseDown(selector);
  const listOptions = await screen.findByRole("listbox", selectorLabel);
  expect(
    within(listOptions)
      .getAllByRole("option")
      .map((option) => option.textContent),
  ).toEqual(["All tasks", "Home", "Empty list"]);
});
