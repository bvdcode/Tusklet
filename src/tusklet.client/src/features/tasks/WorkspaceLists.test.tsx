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

test("manages and selects lists in the workspace popover", async () => {
  const request = vi.fn((url: string) => {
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
              name: "Personal",
              isInbox: false,
              taskCount: 3,
            },
            { id: "empty", name: "Empty list", isInbox: false, taskCount: 0 },
          ]),
        );
      case "/api/tasks?listId=personal":
      case "/api/tasks?listId=empty":
        return Promise.resolve(Response.json([]));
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
    name: "Personal (3)",
  });
  expect(personal.getAttribute("aria-pressed")).toBe("true");
  const empty = within(panel).getByRole("button", { name: "Empty list" });
  expect(within(panel).getByRole("button", { name: "All tasks" })).toBeTruthy();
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
  ).toEqual(["All tasks", "Personal", "Empty list"]);
});
