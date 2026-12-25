import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { openWorkspace } from "../../test/taskWorkspace";
import theme from "../../shared/theme";

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: theme.breakpoints.down("sm").endsWith(query),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("switches lists from the mobile header and hides zero open counts", async () => {
  const { header, filters } = await openWorkspace("/tasks", "none");
  const bar = within(header);
  expect(bar.queryByRole("button", { name: "Task lists" })).toBeNull();
  fireEvent.click(bar.getByRole("button", { name: "All tasks 2" }));
  const menu = within(
    await screen.findByRole("dialog", { name: "Task lists" }),
  );
  expect(menu.getByRole("button", { name: "Inbox 2" })).toBeTruthy();
  fireEvent.click(menu.getByRole("button", { name: "Personal" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const selected = await bar.findByRole("button", { name: "Personal" });
  fireEvent.click(filters);
  const dialog = await screen.findByRole("dialog", { name: "Filters" });
  expect(
    within(dialog).queryByRole("combobox", { name: "Task list" }),
  ).toBeNull();
  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const search = bar.getByRole("button", { name: "Search tasks" });
  fireEvent.click(search);
  expect(bar.getByRole("searchbox")).toBe(document.activeElement);
  expect(selected.closest('[aria-hidden="true"]')).toBeTruthy();
  fireEvent.click(search);
  expect(bar.getByRole("button", { name: "Personal" })).toBe(selected);
});

test("navigates between group headings inside the mobile list", async () => {
  const { scroller, header, scrollTo } = await openWorkspace("/tasks");
  const first = within(scroller).getByRole("button", { name: "To do (2)" });
  const second = within(scroller).getByRole("button", {
    name: "Completed (1)",
  });
  expect(within(header).queryByText("To do (2)")).toBeNull();
  vi.spyOn(scroller, "clientHeight", "get").mockReturnValue(400);
  vi.spyOn(scroller, "scrollHeight", "get").mockReturnValue(1500);
  const heading = second.closest("li");
  if (!heading) {
    throw new Error("Missing heading");
  }
  vi.spyOn(heading, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 620, 320, 44),
  );
  fireEvent.click(first);
  fireEvent.click(
    await screen.findByRole("menuitem", { name: "Completed (1)" }),
  );
  await waitFor(() =>
    expect(scrollTo).toHaveBeenCalledWith({ top: 620, behavior: "smooth" }),
  );
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(
    within(header).getByRole("button", { name: "All tasks 2" }),
  ).toBeTruthy();
});
