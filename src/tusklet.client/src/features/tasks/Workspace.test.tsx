import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { createTaskItem, renderTaskWorkspace } from "../../test/taskWorkspace";
import type { TaskItem } from "./tasksApi";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openWorkspace(path: string) {
  const task: TaskItem = {
    ...createTaskItem("first", "Zebra"),
    note: "Reserve the meeting room",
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
      },
      requestToken: "test-csrf",
    },
    "/api/tasks/lists": [
      { id: "inbox", name: "Inbox" },
      { id: "personal", name: "Personal" },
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

test("opens and searches tasks and undoes completion without reloading the list", async () => {
  const { scroller, header, task, fetchTasks, allTaskReads } =
    await openWorkspace("/tasks/first");
  const directDetails = await screen.findByRole(
    "complementary",
    { name: "Zebra" },
    { timeout: 3000 },
  );
  expect(allTaskReads()).toBe(1);
  scroller.scrollTop = 75;
  expect(within(directDetails).queryByLabelText("Close")).toBeNull();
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

test("sorts, groups and filters tasks by list", async () => {
  const {
    scroller,
    scrollTo,
    header,
    filters,
    fetchTasks,
    allTaskReads,
    groupingEndpoint,
  } = await openWorkspace("/tasks");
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
  expect(scrollTo).toHaveBeenCalledWith({ top: 163, behavior: "smooth" });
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
