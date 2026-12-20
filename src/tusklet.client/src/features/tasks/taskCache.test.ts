import { QueryClient } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { createTaskItem } from "../../test/taskWorkspace";
import {
  applyCompletion,
  refreshTask,
  taskCollectionKey,
  updateCachedTask,
} from "./taskCache";
import { taskItemsKey, type TaskItem } from "./tasksApi";

const key = [...taskItemsKey, "owner"];
const task = createTaskItem("one", "Order pasta");

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each([false, true])(
  "an older list response cannot restore a cleared due date (cached: %s)",
  async (cached) => {
    const client = new QueryClient();
    const listKey = taskCollectionKey("owner", task.listId);
    const allKey = taskCollectionKey("owner");
    const dated = { ...task, dueDate: "2027-04-05" };
    if (cached) {
      client.setQueryData(listKey, [dated]);
    }
    client.setQueryData(allKey, [dated]);
    let finishList!: (items: TaskItem[]) => void;
    const list = new Promise<TaskItem[]>((resolve) => {
      finishList = resolve;
    });
    const loading = client.fetchQuery({
      queryKey: listKey,
      queryFn: () => list,
    });
    const fetch = vi.fn().mockResolvedValue(Response.json([task]));
    vi.stubGlobal("fetch", fetch);
    const refresh = refreshTask(client, "owner", task.id);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    finishList([dated]);
    await Promise.all([loading, refresh]);
    for (const queryKey of [listKey, allKey, [...key, "detail", task.id]]) {
      expect(client.getQueryData(queryKey)).toEqual([task]);
    }
    expect(fetch).toHaveBeenCalledOnce();
    client.clear();
  },
);

test("a delayed detail read cannot undo a more recent edit", async () => {
  const client = new QueryClient();
  client.setQueryData(key, [task]);
  let deliver: ((response: Response) => void) | undefined;
  const late = new Promise<Response>((resolve) => {
    deliver = resolve;
  });
  const saved = { ...task, isImportant: true, note: "New note" };
  const fetch = vi
    .fn()
    .mockReturnValueOnce(late)
    .mockResolvedValueOnce(Response.json([saved]));
  vi.stubGlobal("fetch", fetch);
  const first = refreshTask(client, "owner", task.id);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  updateCachedTask(client, "owner", task.id, (item) => ({
    ...item,
    isImportant: true,
  }));
  deliver?.(Response.json([task]));
  await first;
  await vi.waitFor(() => expect(client.getQueryData(key)).toEqual([saved]));
  client.clear();
});

test("keeps a confirmed completion visible while a failed read retries", async () => {
  const client = new QueryClient();
  client.setQueryData(key, [task]);
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetch);
  applyCompletion(client, "owner", task.id, true, false);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  expect(client.getQueryData<TaskItem[]>(key)?.[0].isCompleted).toBe(true);
  client.clear();
});
