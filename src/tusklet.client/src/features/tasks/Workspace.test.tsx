import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { openWorkspace } from "../../test/taskWorkspace";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("opens task details and keeps scroll position across selection", async () => {
  const { scroller, header, fetchTasks, allTaskReads } =
    await openWorkspace("/tasks/first");
  const directDetails = await screen.findByRole(
    "complementary",
    { name: "Zebra" },
    { timeout: 3000 },
  );
  expect(allTaskReads()).toBe(1);
  scroller.scrollTop = 75;
  expect(within(directDetails).queryByLabelText("Close")).toBeNull();
  expect(
    within(directDetails)
      .getByRole("link", { name: "reservation.pdf" })
      .getAttribute("href"),
  ).toBe("/api/tasks/first/attachments/booking");
  fireEvent.click(await screen.findByRole("button", { name: "Zebra" }));
  await waitFor(() => expect(screen.queryByRole("complementary")).toBeNull());
  expect(screen.getByRole("region", { name: "Tasks" })).toBe(scroller);
  expect(scroller.scrollTop).toBe(75);
  scroller.scrollTop = 0;

  expect(
    within(header).getByRole("link", { name: "Tusklet" }).getAttribute("href"),
  ).toBe("/tasks");
  expect(
    within(header).queryByRole("combobox", { name: "Task list" }),
  ).toBeNull();
  expect(within(header).getByRole("button", { name: "New task" })).toBeTruthy();
  expect(screen.getAllByRole("listitem")[0].textContent).toContain("Zebra");

  const zebra = screen.getByRole("button", { name: "Zebra" });
  const apple = screen.getByRole("button", { name: "Apple" });
  const star = within(apple).getByRole("img", { name: "Important" });
  expect(star.parentElement?.textContent).toContain("Apple");
  const listRequests = fetchTasks.mock.calls.length;
  fireEvent.click(zebra);
  const details = await screen.findByRole("complementary", { name: "Zebra" });
  expect(within(details).getByText("To do")).toBeTruthy();
  expect(zebra.getAttribute("aria-expanded")).toBe("true");

  fireEvent.click(apple);
  await screen.findByRole("complementary", { name: "Apple" });
  expect(zebra.getAttribute("aria-expanded")).toBe("false");
  expect(apple.getAttribute("aria-expanded")).toBe("true");

  fireEvent.click(apple);
  expect(apple.getAttribute("aria-expanded")).toBe("false");
  await waitFor(() => expect(screen.queryByRole("complementary")).toBeNull());

  fireEvent.click(zebra);
  await screen.findByRole("complementary", { name: "Zebra" });
  fireEvent.click(zebra);
  await waitFor(() => expect(screen.queryByRole("complementary")).toBeNull());

  expect(fetchTasks).toHaveBeenCalledTimes(listRequests);
});

test("searches task titles, notes and links locally", async () => {
  const { header, fetchTasks } = await openWorkspace("/tasks");
  const listRequests = fetchTasks.mock.calls.length;
  const search = within(header).getByRole("button", { name: "Search tasks" });
  fireEvent.click(search);
  const searchBox = within(header).getByRole("searchbox", {
    name: "Search tasks",
  });
  expect(document.activeElement).toBe(searchBox);
  for (const term of ["zeb", "MEETING", "agenda"]) {
    fireEvent.change(searchBox, { target: { value: term } });
    expect(screen.getByRole("button", { name: "Zebra" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Apple" })).toBeNull();
  }
  fireEvent.change(searchBox, { target: { value: "unmatched" } });
  expect(screen.getByText("No matching tasks.")).toBeTruthy();
  fireEvent.keyDown(searchBox, { key: "Escape" });
  expect(document.activeElement).toBe(search);
  fireEvent.click(search);
  expect(document.activeElement).toBe(within(header).getByRole("searchbox"));
  fireEvent.click(search);
  expect(screen.getByRole("button", { name: "Apple" })).toBeTruthy();
  expect(fetchTasks).toHaveBeenCalledTimes(listRequests);
});

test("undoes completion without reloading the list", async () => {
  const { scroller, task, allTaskReads } = await openWorkspace("/tasks");
  fireEvent.click(screen.getByRole("button", { name: "Zebra" }));
  const card = await screen.findByRole("complementary", { name: "Zebra" });
  fireEvent.click(within(card).getByRole("button", { name: "Complete Zebra" }));
  await within(card).findByRole("button", { name: "Reopen Zebra" });
  fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
  await within(card).findByRole("button", { name: "Complete Zebra" });
  expect(task.isCompleted).toBe(false);
  expect(allTaskReads()).toBe(1);
  fireEvent.click(within(scroller).getByRole("button", { name: "Zebra" }));
  await waitFor(() => expect(screen.queryByRole("complementary")).toBeNull());
});

test("keeps the return button tied to the task viewport and actual rows", async () => {
  const { scroller } = await openWorkspace("/tasks");
  const content = scroller.firstElementChild;
  if (!(content instanceof HTMLElement)) {
    throw new Error("Missing task list");
  }
  vi.spyOn(scroller, "clientHeight", "get").mockReturnValue(500);
  const height = vi.spyOn(content, "clientHeight", "get").mockReturnValue(2000);
  const back = () => screen.queryByRole("button", { name: "Back to top" });
  expect(back()).toBeNull();
  scroller.scrollTop = 1250;
  fireEvent.scroll(scroller);
  expect(
    await screen.findByRole("button", { name: "Back to top" }),
  ).toBeTruthy();
  height.mockReturnValue(500);
  fireEvent.scroll(scroller);
  await waitFor(() => expect(back()).toBeNull());
});

test("groups open tasks above completed tasks by default without writing a preference", async () => {
  const { header, scroller, fetchTasks, groupingEndpoint } =
    await openWorkspace("/tasks");
  expect(await within(header).findByText("To do (2)")).toBeTruthy();
  expect(within(scroller).getByText("Completed (1)")).toBeTruthy();
  expect(fetchTasks.mock.calls.some(([url]) => url === groupingEndpoint)).toBe(
    false,
  );
});

test("remembers open tasks first independently of grouping and sorting", async () => {
  const { filters, fetchTasks, scroller, allTaskReads } =
    await openWorkspace("/tasks");
  fireEvent.click(filters);
  const grouping = screen.getByRole("combobox", { name: "Group by" });
  const toggle = { name: "Open tasks first" };
  expect(screen.queryByRole("switch", toggle)).toBeNull();
  fireEvent.change(grouping, { target: { value: "none" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Sort by" }), {
    target: { value: "title" },
  });
  fireEvent.click(screen.getByRole("switch", { ...toggle, checked: false }));
  await waitFor(() =>
    expect(fetchTasks).toHaveBeenCalledWith(
      "/api/auth/preferences/openTasksFirst",
      expect.objectContaining({ method: "PUT", body: '{"value":"on"}' }),
    ),
  );
  fireEvent.change(grouping, { target: { value: "status" } });
  expect(screen.queryByRole("switch", toggle)).toBeNull();
  fireEvent.change(grouping, { target: { value: "none" } });
  expect(screen.getByRole("switch", { ...toggle, checked: true })).toBeTruthy();
  fireEvent.keyDown(grouping, { key: "Escape" });
  await waitFor(() =>
    expect(within(scroller).getAllByRole("listitem")[0].textContent).toContain(
      "Yak",
    ),
  );
  expect(allTaskReads()).toBe(1);
});

test("honors an ungrouped view and supports sorting, regrouping and filtering by list", async () => {
  const {
    scroller,
    scrollTo,
    header,
    filters,
    fetchTasks,
    allTaskReads,
    groupingEndpoint,
  } = await openWorkspace("/tasks", "none");
  fireEvent.click(filters);
  const taskList = screen.getByRole("combobox", { name: "Task list" });
  expect(taskList.textContent).toBe("All tasks");
  fireEvent.change(screen.getByRole("combobox", { name: "Sort by" }), {
    target: { value: "title" },
  });
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Sort by" }), {
    key: "Escape",
  });
  await waitFor(() =>
    expect(screen.getAllByRole("listitem")[0].textContent).toContain("Apple"),
  );

  fireEvent.click(filters);
  fireEvent.change(screen.getByRole("combobox", { name: "Group by" }), {
    target: { value: "list" },
  });
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Group by" }), {
    key: "Escape",
  });
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Personal" })).toBeTruthy(),
  );
  await waitFor(() =>
    expect(fetchTasks).toHaveBeenCalledWith(groupingEndpoint, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": "test-csrf",
      },
      body: JSON.stringify({ value: "list" }),
    }),
  );

  fireEvent.click(filters);
  fireEvent.change(screen.getByRole("combobox", { name: "Group by" }), {
    target: { value: "status" },
  });
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Group by" }), {
    key: "Escape",
  });
  expect(
    await within(header).findByRole("button", { name: "To do (2)" }),
  ).toBeTruthy();
  const completedEntries = screen
    .getByRole("list", { name: "Tasks" })
    .querySelectorAll('[data-task-group="completed"]');
  vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 61, 360, 500),
  );
  vi.spyOn(scroller, "scrollHeight", "get").mockReturnValue(2000);
  vi.spyOn(scroller, "clientHeight", "get").mockReturnValue(500);
  let completedTop = 500;
  vi.spyOn(completedEntries[0], "getBoundingClientRect").mockImplementation(
    () => new DOMRect(0, completedTop, 300, 24),
  );
  vi.spyOn(completedEntries[1], "getBoundingClientRect").mockImplementation(
    () => new DOMRect(0, completedTop + 24, 300, 65),
  );
  fireEvent.scroll(scroller);
  expect(
    await within(header).findByRole("button", { name: "To do (2)" }),
  ).toBeTruthy();
  completedTop = 60;
  fireEvent.scroll(scroller);
  expect(
    await within(header).findByRole("button", { name: "Completed (1)" }),
  ).toBeTruthy();
  completedTop = 200;
  fireEvent.scroll(scroller);
  const groupButton = await within(header).findByRole("button", {
    name: "To do (2)",
  });

  scrollTo.mockImplementation(() => {
    completedTop = 37;
    fireEvent.scroll(scroller);
  });
  fireEvent.click(groupButton);
  const groupMenu = await screen.findByRole("menu", { name: "To do (2)" });
  expect(
    within(groupMenu)
      .getByRole("menuitem", { name: "To do (2)" })
      .getAttribute("aria-current"),
  ).toBe("true");
  fireEvent.click(
    within(groupMenu).getByRole("menuitem", { name: "Completed (1)" }),
  );
  await waitFor(() =>
    expect(scrollTo).toHaveBeenCalledWith({ top: 163, behavior: "smooth" }),
  );
  expect(
    await within(header).findByRole("button", { name: "Completed (1)" }),
  ).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

  const taskReads = allTaskReads();
  fireEvent.click(filters);
  const selector = screen.getByRole("combobox", { name: "Task list" });
  fireEvent.mouseDown(selector);
  fireEvent.click(await screen.findByRole("option", { name: "Personal" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Filters" })).toBeNull(),
  );
  expect(screen.queryByText("Zebra")).toBeNull();
  expect(within(header).queryByText("To do (2)")).toBeNull();
  expect(await within(header).findByText("Completed (1)")).toBeTruthy();
  expect(allTaskReads()).toBe(taskReads);
  expect(
    fetchTasks.mock.calls.filter(
      ([url]) => url === "/api/tasks?listId=personal",
    ),
  ).toHaveLength(1);
});
