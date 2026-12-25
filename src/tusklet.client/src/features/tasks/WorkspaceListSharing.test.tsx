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

async function openLists() {
  let joined = true;
  const request = vi.fn((url: string, options?: RequestInit) => {
    switch (url) {
      case "/api/auth/session":
        return Response.json({
          requestToken: "test",
          user: { id: "alex", username: "alex" },
        });
      case "/api/tasks/lists":
        return Response.json([
          { id: "home", name: "Home", openTaskCount: 0 },
          { id: "work", name: "Work", openTaskCount: 2, isShared: true },
          ...(joined
            ? [
                {
                  id: "team",
                  name: "Team",
                  openTaskCount: 0,
                  isMember: true,
                  isShared: true,
                },
              ]
            : []),
        ]);
      case "/api/tasks?listId=home":
        return Response.json([]);
      case "/api/tasks/lists/work/sharing":
        return Response.json({
          members: [{ id: "sam", username: "sam" }],
          pendingInvitations: [],
        });
      case "/api/tasks/lists/team/members/alex":
        expect(options?.method).toBe("DELETE");
        joined = false;
        return new Response(null, { status: 204 });
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
  vi.stubGlobal("fetch", request);
  renderApp("/tasks?list=home");
  fireEvent.click(await screen.findByRole("button", { name: "Task lists" }));
  const lists = within(
    await screen.findByRole("dialog", { name: "Task lists" }),
  );
  return { lists, request };
}

test("opens access for the indicated list without changing the selection", async () => {
  const { lists, request } = await openLists();
  const access = lists.getByRole("button", {
    name: "List access",
    description: "Work",
  });
  expect(lists.getAllByRole("button", { name: "List access" })).toHaveLength(2);
  expect(lists.getByRole("button", { name: "Work 2" }).contains(access)).toBe(
    false,
  );
  fireEvent.click(access);
  const dialog = await screen.findByRole("dialog", { name: "Work" });
  await within(dialog).findByRole("button", { name: "Remove sam" });
  expect(
    within(dialog).getByRole("button", { name: "Create invite link" }),
  ).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(dialog.isConnected).toBe(false));
  expect(
    lists.getByRole("button", { name: "Home", pressed: true }),
  ).toBeTruthy();
  expect(request.mock.calls.flat()).not.toContain("/api/tasks?listId=work");
});

test("shows members only their option to leave and waits for explicit action", async () => {
  const { lists, request } = await openLists();
  fireEvent.click(
    lists.getByRole("button", { name: "List access", description: "Team" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Team" });
  expect(
    within(dialog).queryByRole("button", { name: "Create invite link" }),
  ).toBeNull();
  expect(request.mock.calls.flat()).not.toContain(
    "/api/tasks/lists/team/sharing",
  );
  expect(request.mock.calls.flat()).not.toContain(
    "/api/tasks/lists/team/members/alex",
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Leave list" }));
  await waitFor(() => expect(dialog.isConnected).toBe(false));
  await waitFor(() =>
    expect(lists.queryByRole("button", { name: "Team" })).toBeNull(),
  );
  expect(request.mock.calls.flat()).toContain(
    "/api/tasks/lists/team/members/alex",
  );
});
