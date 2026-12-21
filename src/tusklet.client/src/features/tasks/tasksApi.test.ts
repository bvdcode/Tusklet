import { afterEach, expect, test, vi } from "vitest";
import { createTask, importTasks } from "./tasksApi";

const request = { requestToken: "csrf", connectionId: "connection" };

afterEach(() => {
  vi.unstubAllGlobals();
});

test("uses the shared JSON mutation transport", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ listId: "list" }));
  vi.stubGlobal("fetch", fetch);

  await createTask(
    {
      listId: "list",
      title: "Task",
      note: null,
      dueDate: null,
      isImportant: false,
    },
    request,
  );

  expect(fetch).toHaveBeenCalledWith(
    "/api/tasks",
    expect.objectContaining({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": "csrf",
        "X-Tusklet-Connection-Id": "connection",
      },
      body: JSON.stringify({
        listId: "list",
        title: "Task",
        note: null,
        dueDate: null,
        isImportant: false,
      }),
    }),
  );
});

test("keeps multipart requests free of a JSON content type", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ lists: 1 }));
  vi.stubGlobal("fetch", fetch);

  await importTasks(new File(["backup"], "backup.zip"), request, false);

  expect(fetch).toHaveBeenCalledWith(
    "/api/tasks/import?preview=false",
    expect.objectContaining({
      method: "POST",
      headers: {
        "X-CSRF-Token": "csrf",
        "X-Tusklet-Connection-Id": "connection",
      },
      body: expect.any(FormData),
    }),
  );
});
