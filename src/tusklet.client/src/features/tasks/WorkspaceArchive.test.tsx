import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";
import type { TaskItem } from "./tasksApi";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("moves an unfinished task between the main list and the archive", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  const task: TaskItem = {
    id: "prototype",
    listId: "inbox",
    title: "Revisit the prototype",
    dueDate: "2026-11-28",
    archivedAt: null,
    isCompleted: false,
    completedAt: null,
    completedBy: null,
    isImportant: false,
    note: null,
    progress: null,
    startsAt: null,
    reminderAt: null,
    reminderEnabled: null,
    recurrence: null,
    links: [],
    steps: [],
  };
  const fetchTasks = vi.fn((url: string, options?: RequestInit) => {
    switch (url) {
      case "/api/auth/session":
        return Promise.resolve(
          Response.json({
            requestToken: "test-csrf",
            user: { id: "owner", username: "alex" },
          }),
        );
      case "/api/tasks/lists":
        return Promise.resolve(
          Response.json([{ id: "inbox", name: "Inbox", isInbox: true }]),
        );
      case "/api/tasks":
        return Promise.resolve(Response.json(task.archivedAt ? [] : [task]));
      case "/api/tasks?archived=true":
        return Promise.resolve(Response.json(task.archivedAt ? [task] : []));
      case "/api/tasks/prototype":
        task.archivedAt =
          options?.body === '{"isArchived":true}'
            ? new Date().toISOString()
            : null;
        return Promise.resolve(new Response(null, { status: 204 }));
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
  vi.stubGlobal("fetch", fetchTasks);
  renderApp("/tasks");

  const taskLabel = { name: task.title };
  const button = await screen.findByRole("button", taskLabel);
  const row = button.closest("li");
  fireEvent.contextMenu(button);
  fireEvent.click(
    await screen.findByRole("menuitem", { name: "Archive task" }),
  );
  await waitFor(() =>
    expect(row?.getAttribute("data-row-transition")).toBe("exit"),
  );
  expect(row?.hasAttribute("inert")).toBe(true);
  expect(screen.queryByRole("button", taskLabel)).toBeNull();
  await waitFor(() => expect(row?.isConnected).toBe(false));

  fireEvent.click(screen.getByRole("button", { name: "Filters" }));
  const switchLabel = { name: "Show archived" };
  const filtersLabel = { name: "Filters" };
  fireEvent.click(screen.getByRole("switch", switchLabel));
  expect(
    screen.getByRole("switch", { ...switchLabel, checked: true }),
  ).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("dialog", filtersLabel), {
    key: "Escape",
  });
  await waitFor(() =>
    expect(screen.queryByRole("dialog", filtersLabel)).toBeNull(),
  );
  expect(screen.queryByText("Archive", { exact: true })).toBeNull();
  fireEvent.contextMenu(await screen.findByRole("button", taskLabel));
  fireEvent.click(
    await screen.findByRole("menuitem", { name: "Restore from archive" }),
  );
  expect(await screen.findByText("No archived tasks.")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Filters" }));
  fireEvent.click(screen.getByRole("switch", switchLabel));
  expect(
    screen.getByRole("switch", { ...switchLabel, checked: false }),
  ).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("dialog", filtersLabel), {
    key: "Escape",
  });
  expect(await screen.findByRole("button", taskLabel)).toBeTruthy();
  expect(task.isCompleted).toBe(false);
});
