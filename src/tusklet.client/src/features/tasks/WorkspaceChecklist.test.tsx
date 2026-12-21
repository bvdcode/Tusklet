import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";
import TaskChecklist from "./TaskChecklist";
import type { TaskItem, TaskStep } from "./tasksApi";
import { taskDraftsKey } from "./useTaskDrafts";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("keeps failed step edits with their task when the details panel changes", async () => {
  const client = new QueryClient();
  const request = vi.fn(() =>
    Promise.resolve(new Response(null, { status: 503 })),
  );
  vi.stubGlobal("fetch", request);
  function checklist(taskId: string) {
    return (
      <QueryClientProvider client={client}>
        <TaskChecklist
          key={taskId}
          taskId={taskId}
          ownerId="owner"
          requestToken="token"
          isRecurring={false}
          steps={[{ id: "label", title: "Labels", isCompleted: false }]}
        />
      </QueryClientProvider>
    );
  }
  const { rerender } = render(checklist("first"));
  const rename = screen.getByRole("textbox", { name: "Edit step Labels" });
  fireEvent.change(rename, { target: { value: "Check labels" } });
  fireEvent.blur(rename);
  const add = screen.getByRole("textbox", { name: "Add step" });
  fireEvent.change(add, { target: { value: "Pack boxes" } });
  fireEvent.click(screen.getByRole("button", { name: "Add step" }));
  rerender(checklist("second"));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(screen.queryByDisplayValue("Pack boxes")).toBeNull();
  expect(screen.queryByDisplayValue("Check labels")).toBeNull();
  expect(client.getQueriesData({ queryKey: taskDraftsKey })).toEqual([
    [
      taskDraftsKey,
      { "owner:first": { add: "Pack boxes", "step:label": "Check labels" } },
    ],
  ]);
  rerender(checklist("first"));
  expect(screen.getByDisplayValue("Pack boxes")).toBeTruthy();
  expect(screen.getByDisplayValue("Check labels")).toBeTruthy();
  client.clear();
});

test("edits a task checklist and updates progress in details and the list", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  const task: TaskItem = {
    id: "print",
    listId: "inbox",
    title: "Print the pack",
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
    steps: [{ id: "labels", title: "Print labels", isCompleted: true }],
  };
  let added: TaskStep = {
    id: "guide",
    title: "Print the guide",
    isCompleted: false,
  };
  let finishCompletion!: () => void;
  const requests = vi.fn((path: string, options?: RequestInit) => {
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
            pictureUrl: null,
          },
          requestToken: "test-csrf",
        });
      case "/api/tasks/lists":
        return Response.json([{ id: "inbox", name: "Inbox" }]);
      case "/api/tasks?taskId=print":
      case "/api/tasks":
        return Response.json([task]);
      case "/api/tasks/print/steps": {
        const { title }: Pick<TaskStep, "title"> = JSON.parse(
          String(options?.body),
        );
        added = { id: "guide", title, isCompleted: false };
        task.steps = [...task.steps, added];
        return Response.json(added, { status: 201 });
      }
      case "/api/tasks/print/steps/guide/completion":
        return new Promise<Response>((resolve) => {
          finishCompletion = () => {
            added.isCompleted =
              options?.body === JSON.stringify({ isCompleted: true });
            task.isCompleted = task.steps.every((step) => step.isCompleted);
            resolve(
              Response.json({
                taskCompleted: task.isCompleted,
                taskReopened: !task.isCompleted,
              }),
            );
          };
        });
      case "/api/tasks/print/steps/guide":
        if (options?.method === "DELETE") {
          task.steps = task.steps.filter(({ id }) => id !== "guide");
        } else {
          added.title = "Print the updated guide";
        }
        return new Response(null, { status: 204 });
      case "/api/tasks/print/steps/labels":
        task.steps = task.steps.filter(({ id }) => id !== "labels");
        return new Response(null, { status: 204 });
      default:
        return new Response(null, { status: 404 });
    }
  });
  vi.stubGlobal("fetch", (path: string, options?: RequestInit) =>
    Promise.resolve(requests(path, options)),
  );
  renderApp("/tasks/print");

  const steps = within(await screen.findByRole("region", { name: "Steps" }));
  const assertProgress = (progress: string) => {
    expect(steps.getByRole("status").textContent).toBe(progress);
    expect(
      screen.getByRole("button", { name: task.title, description: progress }),
    ).toBeTruthy();
  };
  assertProgress("1 of 1");
  expect(steps.getByRole("checkbox", { name: "Print labels" })).toHaveProperty(
    "checked",
    true,
  );

  fireEvent.change(steps.getByRole("textbox", { name: "Add step" }), {
    target: { value: "  Print the guide  " },
  });
  fireEvent.click(steps.getByRole("button", { name: "Add step" }));
  const titleInput = await steps.findByRole("textbox", {
    name: `Edit step ${added.title}`,
  });
  assertProgress("1 of 2");
  expect(requests).toHaveBeenCalledWith("/api/tasks/print/steps", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": "test-csrf",
    },
    body: JSON.stringify({ title: added.title }),
  });

  titleInput.focus();
  fireEvent.change(titleInput, { target: { value: "Discard this" } });
  fireEvent.keyDown(titleInput, { key: "Escape" });
  expect(titleInput).toHaveProperty("value", added.title);
  expect(requests).not.toHaveBeenCalledWith(
    "/api/tasks/print/steps/guide",
    expect.anything(),
  );

  titleInput.focus();
  fireEvent.change(titleInput, {
    target: { value: "  Print the updated guide  " },
  });
  fireEvent.keyDown(titleInput, { key: "Enter" });
  const guide = await steps.findByRole("checkbox", {
    name: "Print the updated guide",
  });
  expect(guide).toHaveProperty("checked", false);
  expect(requests).toHaveBeenCalledWith(
    "/api/tasks/print/steps/guide",
    expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ title: "Print the updated guide" }),
    }),
  );

  fireEvent.click(guide);
  expect(steps.queryByRole("progressbar")).toBeNull();
  expect(
    await steps.findByRole("progressbar", { name: "Loading" }),
  ).toBeTruthy();
  expect(guide.getAttribute("aria-busy")).toBe("true");
  expect(guide).toHaveProperty("checked", false);
  assertProgress("1 of 2");
  const labels = steps.getByRole("checkbox", { name: "Print labels" });
  expect(labels.getAttribute("aria-disabled")).toBe("false");
  expect(
    steps.getByRole("button", { name: "Remove step Print labels" }),
  ).toHaveProperty("disabled", false);
  expect(
    steps.getByRole("textbox", { name: "Edit step Print labels" }),
  ).toHaveProperty("readOnly", false);
  fireEvent.click(guide);
  expect(
    requests.mock.calls.filter(
      ([path]) => path === "/api/tasks/print/steps/guide/completion",
    ),
  ).toHaveLength(1);

  finishCompletion();
  await waitFor(() => assertProgress("2 of 2"));
  expect(steps.queryByRole("progressbar")).toBeNull();
  expect(guide).toHaveProperty("checked", true);
  expect(
    screen.getByRole("checkbox", { name: `Reopen ${task.title}` }),
  ).toHaveProperty("checked", true);

  fireEvent.click(
    steps.getByRole("button", { name: "Remove step Print labels" }),
  );
  await waitFor(() => assertProgress("1 of 1"));
  expect(steps.queryByRole("checkbox", { name: "Print labels" })).toBeNull();

  fireEvent.click(
    steps.getByRole("button", { name: "Remove step Print the updated guide" }),
  );
  await waitFor(() =>
    expect(steps.queryByRole("textbox", { name: "Add step" })).toBeNull(),
  );
  const addFirst = steps.getByRole("button", { name: "Add step" });
  fireEvent.click(addFirst);
  const firstInput = steps.getByRole("textbox", { name: "Add step" });
  expect(document.activeElement).toBe(firstInput);
  fireEvent.change(firstInput, { target: { value: "Discard this step" } });
  fireEvent.keyDown(firstInput, { key: "Escape" });
  await waitFor(() =>
    expect(steps.queryByRole("textbox", { name: "Add step" })).toBeNull(),
  );
  expect(document.activeElement).toBe(addFirst);

  fireEvent.click(addFirst);
  const newInput = steps.getByRole("textbox", { name: "Add step" });
  fireEvent.change(newInput, { target: { value: "  Pack the labels  " } });
  fireEvent.blur(newInput, {
    relatedTarget: steps.getByRole("button", { name: "Add step" }),
  });
  expect(addFirst.getAttribute("aria-expanded")).toBe("true");
  expect(
    requests.mock.calls.filter(([path]) => path === "/api/tasks/print/steps"),
  ).toHaveLength(1);
  fireEvent.blur(newInput, {
    relatedTarget: screen.getByRole("button", { name: "Due date" }),
  });
  await steps.findByRole("checkbox", { name: "Pack the labels" });
  expect(
    requests.mock.calls
      .filter(([path]) => path === "/api/tasks/print/steps")
      .map(([, init]) => init?.body),
  ).toEqual([
    JSON.stringify({ title: "Print the guide" }),
    JSON.stringify({ title: "Pack the labels" }),
  ]);
});
