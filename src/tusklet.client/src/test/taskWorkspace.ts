import { screen, within } from "@testing-library/react";
import { vi } from "vitest";
import type { TaskItem } from "../features/tasks/tasksApi";
import type { TaskGrouping } from "../features/tasks/taskView";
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

export async function openWorkspace(path: string, taskGrouping?: TaskGrouping) {
  const task: TaskItem = {
    ...createTaskItem("first", "Zebra"),
    note: "Reserve the meeting room",
    attachments: [{ id: "booking", fileName: "reservation.pdf" }],
    links: [
      {
        id: "link",
        url: "https://example.com",
        displayName: "Agenda",
        applicationName: null,
      },
    ],
  };
  const personalTask: TaskItem = {
    ...task,
    id: "second",
    listId: "personal",
    title: "Apple",
    note: null,
    links: [],
    isCompleted: true,
    isImportant: true,
  };
  const groupingEndpoint = "/api/auth/preferences/taskGrouping";
  const responses = {
    "/api/auth/session": {
      setupRequired: false,
      openIdEnabled: false,
      user: {
        id: "owner",
        username: "alex",
        isAdmin: false,
        openIdLinked: false,
        pictureUrl: null,
        preferences: { taskGrouping },
      },
      requestToken: "test-csrf",
    },
    "/api/tasks/lists": [
      { id: "inbox", name: "Inbox", openTaskCount: 2 },
      { id: "personal", name: "Personal", openTaskCount: 0 },
    ],
    "/api/tasks": [
      task,
      { ...task, id: "third", title: "Yak", note: null, links: [] },
      personalTask,
    ],
    "/api/tasks?listId=personal": [personalTask],
    "/api/tasks?taskId=first": [task],
    [groupingEndpoint]: null,
    "/api/auth/preferences/taskSorting": null,
    "/api/auth/preferences/openTasksFirst": null,
    "/api/auth/preferences/taskListId": null,
  };
  const completionEndpoint = "/api/tasks/first/completion";
  const fetchTasks = vi.fn(
    (
      url: keyof typeof responses | typeof completionEndpoint,
      options?: RequestInit,
    ) => {
      if (url === completionEndpoint) {
        task.isCompleted =
          options?.body === JSON.stringify({ isCompleted: true });
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(
        responses[url] === null
          ? new Response(null, { status: 204 })
          : Response.json(responses[url]),
      );
    },
  );
  const allTaskReads = () =>
    fetchTasks.mock.calls.filter(([url]) => url === "/api/tasks").length;
  vi.stubGlobal("fetch", fetchTasks);
  const { scroller, scrollTo } = await renderTaskWorkspace(path, task.title);
  const header = screen.getByRole("banner");
  const filters = within(header).getByRole("button", { name: "Filters" });
  return {
    scroller,
    scrollTo,
    header,
    filters,
    task,
    fetchTasks,
    allTaskReads,
    groupingEndpoint,
  };
}
