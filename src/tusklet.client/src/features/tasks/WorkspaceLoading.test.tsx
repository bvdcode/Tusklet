import { QueryClient } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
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
  completedBy: null,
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

test("keeps the task surface visible until a directly opened list loads", async () => {
  let finishLists!: () => void;
  let finishItems!: () => void;
  const endpoint = "/api/tasks?listId=work";
  const request = vi.fn((path: keyof typeof responses | typeof endpoint) => {
    switch (path) {
      case "/api/tasks/lists":
        return new Promise<Response>((resolve) => {
          finishLists = () =>
            resolve(
              Response.json([{ id: "work", name: "Work", isInbox: false }]),
            );
        });
      case endpoint:
        return new Promise<Response>((resolve) => {
          finishItems = () =>
            resolve(Response.json([{ ...task, listId: "work" }]));
        });
      default:
        return Promise.resolve(Response.json(responses[path]));
    }
  });
  vi.stubGlobal("fetch", request);
  renderApp("/tasks?list=work");

  const surface = await screen.findByRole("region", {
    name: "Tasks",
    busy: true,
  });
  expect(screen.queryByText("No tasks yet.")).toBeNull();
  expect(request.mock.calls.flat()).not.toContain("/api/tasks");
  await act(async () => finishLists());
  await waitFor(() => expect(request.mock.calls.flat()).toContain(endpoint));
  expect(request.mock.calls.flat()).not.toContain("/api/tasks");
  expect(screen.getByRole("region", { name: "Tasks", busy: true })).toBe(
    surface,
  );

  await act(async () => finishItems());
  await screen.findByRole("button", { name: task.title });
  expect(screen.getByRole("region", { name: "Tasks", busy: false })).toBe(
    surface,
  );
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
    expect(
      screen.getByRole("region", { name: "Tasks", busy: false }),
    ).toBeTruthy();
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
    expect(
      screen.queryByRole("region", { name: "Tasks", busy: true }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: task.title })).toBeNull();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("button", { name: task.title }),
    ).toBeTruthy();
    expect(screen.queryByText("Could not load tasks.")).toBeNull();
  },
);
