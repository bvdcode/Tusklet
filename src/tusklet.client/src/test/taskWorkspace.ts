import { screen, within } from "@testing-library/react";
import { vi } from "vitest";
import type { TaskItem } from "../features/tasks/tasksApi";
import { renderApp } from "./renderApp";

export function createTaskItem(id: string, title: string): TaskItem {
  return {
    id,
    listId: "inbox",
    title,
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
}

export async function renderTaskWorkspace(path: string, taskTitle: string) {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  renderApp(path);
  const scroller = await screen.findByRole(
    "region",
    { name: "Tasks" },
    { timeout: 3000 },
  );
  await within(scroller).findByRole("button", { name: taskTitle });
  const scrollTo = vi.fn();
  Object.defineProperty(scroller, "scrollTo", { value: scrollTo });
  return { scroller, scrollTo };
}
