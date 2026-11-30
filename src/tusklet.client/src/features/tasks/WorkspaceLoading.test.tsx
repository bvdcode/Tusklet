import { QueryClient } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";
import { taskItemsKey, taskListsKey, type TaskItem } from "./tasksApi";

const task: TaskItem = {
  id: "draft",
  listId: "inbox",
  title: "Draft release notes",
  note: null,
  archivedAt: null,
  dueDate: null,
  isImportant: false,
  isCompleted: false,
  completedAt: null,
  progress: null,
  startsAt: null,
  reminderAt: null,
  reminderEnabled: null,
  recurrence: null,
  links: [],
  steps: [],
};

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
    },
    requestToken: "test-csrf",
  },
  "/api/tasks/lists": [{ id: "inbox", name: "Inbox", isInbox: true }],
  "/api/tasks": [task],
};

const taskQueries = [
  { endpoint: "/api/tasks/lists", key: [...taskListsKey, "owner"] },
  { endpoint: "/api/tasks", key: [...taskItemsKey, "owner", null] },
] as const;

function stubTaskRequests(
  shouldFail: (path: keyof typeof responses) => boolean,
) {
  vi.stubGlobal("fetch", (path: keyof typeof responses) =>
    Promise.resolve(
      shouldFail(path)
        ? new Response(null, { status: 503 })
        : Response.json(responses[path]),
    ),
  );
}

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test.each(taskQueries)(
  "keeps cached tasks usable when refreshing $endpoint fails",
  async ({ endpoint, key }) => {
    let fail = false;
    stubTaskRequests((path) => fail && path === endpoint);
    const queryClient = new QueryClient();
    renderApp("/tasks", queryClient);
    const row = await screen.findByRole("button", { name: task.title });

    fail = true;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: key });
    });

    expect(queryClient.getQueryState(key)?.status).toBe("error");
    fireEvent.click(row);
    expect(
      await screen.findByRole("complementary", { name: task.title }),
    ).toBeTruthy();
    expect(screen.queryByText("Could not load tasks.")).toBeNull();
    expect(
      screen.getByRole("button", { name: "New task" }).hasAttribute("disabled"),
    ).toBe(false);
  },
);

test.each(taskQueries)(
  "offers a retry when $endpoint fails on the initial load",
  async ({ endpoint }) => {
    let fail = true;
    stubTaskRequests((path) => fail && path === endpoint);
    renderApp("/tasks");

    expect(await screen.findByText("Could not load tasks.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: task.title })).toBeNull();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("button", { name: task.title }),
    ).toBeTruthy();
    expect(screen.queryByText("Could not load tasks.")).toBeNull();
  },
);
