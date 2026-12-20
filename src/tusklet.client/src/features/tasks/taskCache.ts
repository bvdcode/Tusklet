import { isCancelledError, type QueryClient } from "@tanstack/react-query";
import {
  readTaskItems,
  taskItemsKey,
  taskListsKey,
  type TaskItem,
} from "./tasksApi";

export type TaskDrafts = Record<string, string>;

export function taskCollectionKey(
  ownerId: string,
  listId?: string,
  archived = false,
) {
  return [
    ...taskItemsKey,
    ownerId,
    listId ?? null,
    ...(archived ? ["archived"] : []),
  ];
}

export function withoutDraft(draftId: string) {
  return (drafts: TaskDrafts | undefined) => {
    if (drafts && draftId in drafts) {
      const remaining = { ...drafts };
      delete remaining[draftId];
      return remaining;
    }
  };
}

export function updateCachedTask(
  client: QueryClient,
  ownerId: string,
  id: string,
  update: (task: TaskItem) => TaskItem,
) {
  const detail = [...taskItemsKey, ownerId, "detail", id];
  if (client.isFetching({ queryKey: detail })) {
    void refreshTask(client, ownerId, id);
  }
  client.setQueriesData<TaskItem[]>(
    { queryKey: [...taskItemsKey, ownerId] },
    (items) => {
      if (!items) {
        return;
      }
      const index = items.findIndex((item) => item.id === id);
      if (index < 0) {
        return;
      }
      const result = items.slice();
      result[index] = update(items[index]);
      return result;
    },
  );
}

export function applyCompletion(
  client: QueryClient,
  ownerId: string,
  id: string,
  completed: boolean,
  recurring: boolean,
) {
  updateCachedTask(client, ownerId, id, (task) => ({
    ...task,
    isCompleted: completed,
    completedAt: completed ? task.completedAt : null,
    completedBy: completed ? task.completedBy : null,
  }));
  if (recurring) {
    for (const key of [taskItemsKey, taskListsKey]) {
      void client.invalidateQueries({ queryKey: [...key, ownerId] });
    }
  } else {
    void refreshTask(client, ownerId, id);
  }
}

async function readLiveTask(
  client: QueryClient,
  ownerId: string,
  id: string,
  signal: AbortSignal,
) {
  const items = await readTaskItems(signal, undefined, false, id);
  const [task] = items;
  if (task) {
    const cache = client.getQueryCache();
    const pendingLists = [undefined, task.listId].map(
      (listId) =>
        cache.find({
          queryKey: taskCollectionKey(ownerId, listId, !!task.archivedAt),
          fetchStatus: "fetching",
        })?.promise,
    );
    await Promise.allSettled(pendingLists);
  }
  return items;
}

export async function refreshTask(
  client: QueryClient,
  ownerId: string,
  id: string,
) {
  const queryKey = [...taskItemsKey, ownerId, "detail", id];
  await client.cancelQueries({ queryKey });
  try {
    const [task] = await client.fetchQuery({
      queryKey,
      queryFn: ({ signal }) => readLiveTask(client, ownerId, id, signal),
      retry: 1,
    });
    if (task) {
      updateCachedTask(client, ownerId, id, () => task);
    }
  } catch (error) {
    if (!isCancelledError(error)) {
      await client.invalidateQueries({ queryKey: [...taskItemsKey, ownerId] });
    }
  }
}
