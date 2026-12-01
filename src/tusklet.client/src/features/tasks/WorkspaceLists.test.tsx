import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp } from "../../test/renderApp";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("opens list management directly and returns to the selected list", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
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
          return Promise.resolve(Response.json([]));
        default:
          throw new Error(`Unexpected request: ${url}`);
      }
    }),
  );
  renderApp("/tasks?list=personal");

  fireEvent.click(await screen.findByRole("link", { name: "Task lists" }));

  expect(
    await screen.findByRole("heading", { name: "Task lists" }),
  ).toBeTruthy();
  expect(screen.getByText("Personal (3)")).toBeTruthy();
  expect(screen.getByText("Empty list", { exact: true })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));

  fireEvent.click(await screen.findByRole("button", { name: "Filters" }));
  const selectorLabel = { name: "Task list" };
  const selector = await screen.findByRole("combobox", selectorLabel);
  await within(selector).findByText("Personal");
  fireEvent.mouseDown(selector);
  const listOptions = await screen.findByRole("listbox", selectorLabel);
  expect(
    within(listOptions)
      .getAllByRole("option")
      .map((option) => option.textContent),
  ).toEqual(["All tasks", "Personal", "Empty list"]);
});
