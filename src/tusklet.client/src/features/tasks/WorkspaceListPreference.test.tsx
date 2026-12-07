import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("restores the last selected list when opening the workspace", async () => {
  let savedListId = "";
  const request = vi.fn((url: string, options?: RequestInit) => {
    switch (url) {
      case "/api/auth/session":
        return Response.json({
          requestToken: "test",
          user: {
            id: "owner",
            username: "alex",
            preferences: { taskListId: savedListId },
          },
        });
      case "/api/auth/preferences/taskListId": {
        const payload: { value: string } = JSON.parse(String(options?.body));
        savedListId = payload.value;
        return new Response(null, { status: 204 });
      }
      case "/api/tasks/lists":
        return Response.json([
          { id: "personal", name: "Personal", isInbox: false },
          { id: "work", name: "Work", isInbox: false },
        ]);
      case "/api/tasks":
      case "/api/tasks?listId=personal":
      case "/api/tasks?listId=work":
        return Response.json([]);
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
  vi.stubGlobal("fetch", request);

  async function openLists() {
    fireEvent.click(await screen.findByRole("button", { name: "Task lists" }));
    return within(await screen.findByRole("dialog", { name: "Task lists" }));
  }

  const first = renderApp("/tasks");
  fireEvent.click((await openLists()).getByRole("button", { name: "Work" }));
  await waitFor(() => expect(savedListId).toBe("work"));
  first.unmount();
  request.mockClear();

  const reopened = renderApp("/tasks");
  const lists = await openLists();
  expect(
    lists.getByRole("button", { name: "Work", pressed: true }),
  ).toBeTruthy();
  const reads = request.mock.calls.map(([url]) => url);
  expect(reads).toContain("/api/tasks?listId=work");
  expect(reads).not.toContain("/api/tasks");
  reopened.unmount();

  const linked = renderApp("/tasks?list=personal");
  expect(
    (await openLists()).getByRole("button", {
      name: "Personal",
      pressed: true,
    }),
  ).toBeTruthy();
  expect(savedListId).toBe("work");
  linked.unmount();

  const due = renderApp("/tasks?due=today");
  expect(
    (await openLists()).getByRole("button", {
      name: "All tasks",
      pressed: true,
    }),
  ).toBeTruthy();
  expect(savedListId).toBe("work");
  due.unmount();

  const reset = renderApp("/tasks");
  fireEvent.click(
    (await openLists()).getByRole("button", { name: "All tasks" }),
  );
  await waitFor(() => expect(savedListId).toBe(""));
  reset.unmount();

  renderApp("/tasks");
  expect(
    (await openLists()).getByRole("button", {
      name: "All tasks",
      pressed: true,
    }),
  ).toBeTruthy();
});
