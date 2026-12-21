import { QueryClient, QueryObserver } from "@tanstack/react-query";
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

test.each(["initial", "background", "local edit"] as const)(
  "replaces an older list read after a task change (%s)",
  async (source) => {
    const client = new QueryClient();
    const listKey = taskCollectionKey("owner", task.listId);
    const allKey = taskCollectionKey("owner");
    const dated = { ...task, dueDate: "2027-04-05" };
    if (source !== "initial") {
      client.setQueryData(listKey, [dated]);
    }
    client.setQueryData(allKey, [dated]);
    let finishList!: (items: TaskItem[]) => void;
    const list = new Promise<TaskItem[]>((resolve) => {
      finishList = resolve;
    });
    const readList = vi
      .fn()
      .mockReturnValueOnce(list)
      .mockResolvedValue([task]);
    const observer = new QueryObserver(client, {
      queryKey: listKey,
      queryFn: readList,
    });
    const unsubscribe = observer.subscribe(() => {});
    const fetch = vi.fn().mockResolvedValue(Response.json([task]));
    vi.stubGlobal("fetch", fetch);
    if (source === "local edit") {
      updateCachedTask(client, "owner", task.id, (item) => ({
        ...item,
        dueDate: null,
      }));
      expect(fetch).not.toHaveBeenCalled();
    } else {
      await refreshTask(client, "owner", task.id);
      expect(fetch).toHaveBeenCalledOnce();
      expect(client.getQueryData([...key, "detail", task.id])).toEqual([task]);
    }
    expect(readList).toHaveBeenCalledTimes(2);
    finishList([dated]);
    await vi.waitFor(() =>
      expect(client.getQueryData(listKey)).toEqual([task]),
    );
    expect(client.getQueryData(allKey)).toEqual([task]);
    unsubscribe();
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
