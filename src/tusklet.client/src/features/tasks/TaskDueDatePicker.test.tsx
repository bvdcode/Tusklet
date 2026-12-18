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
import type { TaskItem } from "./tasksApi";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("reports a failed due-date save outside the picker and keeps the picker open", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  const task: TaskItem = {
    id: "task",
    listId: "inbox",
    title: "Review schedule",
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
    steps: [],
  };
  let unavailable = true;
  vi.stubGlobal("fetch", async (path: string, options?: RequestInit) => {
    switch (path) {
      case "/api/auth/session":
        return Response.json({
          setupRequired: false,
          openIdEnabled: false,
          user: {
            id: "owner",
            username: "alex",
            isAdmin: false,
            openIdLinked: false,
          },
          requestToken: "test-csrf",
        });
      case "/api/tasks/lists":
        return Response.json([{ id: "inbox", name: "Inbox" }]);
      case "/api/tasks":
        return Response.json([task]);
      case "/api/tasks/task": {
        if (unavailable) {
          return new Response(null, { status: 502 });
        }
        const { dueDate }: Pick<TaskItem, "dueDate"> = JSON.parse(
          String(options?.body),
        );
        task.dueDate = dueDate;
        return new Response(null, { status: 204 });
      }
      default:
        return new Response(null, { status: 404 });
    }
  });

  renderApp("/tasks/task");
  fireEvent.click(await screen.findByRole("button", { name: "Due date" }));
  const picker = await screen.findByRole("dialog", { name: "Due date" });
  const tomorrow = within(picker).getByRole("button", { name: "Tomorrow" });
  fireEvent.click(tomorrow);
  const notice = await screen.findByText(
    "Could not save the due date. The server is temporarily unavailable (HTTP 502).",
  );
  expect(picker.contains(notice)).toBe(false);
  expect(notice.closest('[aria-hidden="true"]')).toBeNull();
  expect(screen.getByRole("dialog", { name: "Due date" })).toBe(picker);

  unavailable = false;
  fireEvent.click(tomorrow);
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Due date" })).toBeNull(),
  );
  expect(task.dueDate).toBe(
    getShortcutDate(
      "tomorrow",
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    ),
  );
});
