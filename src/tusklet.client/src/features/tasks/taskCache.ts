import {
  isCancelledError,
  type QueryClient,
  type QueryFilters,
} from "@tanstack/react-query";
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
  const detail = { queryKey: [...taskItemsKey, ownerId, "detail", id] };
  const wasReadingDetail = client.isFetching(detail) > 0;
  void client.cancelQueries(detail);
  writeTask(client, ownerId, id, update);
  if (wasReadingDetail) {
    void refreshTask(client, ownerId, id);
  }
}

function writeTask(
  client: QueryClient,
  ownerId: string,
  id: string,
  update: (task: TaskItem) => TaskItem,
  refreshWholeList = false,
) {
  const queryKey = [...taskItemsKey, ownerId];
  const pending = client.getQueryCache().findAll({
    queryKey,
    fetchStatus: "fetching",
    predicate: (query) => query.queryKey[queryKey.length] !== "detail",
  });
  const affected: QueryFilters = {
    queryKey,
    predicate: (query) => pending.includes(query),
  };
  void client.cancelQueries(affected);
  client.setQueriesData<TaskItem[]>({ queryKey }, (items) => {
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
  });
  if (refreshWholeList) {
    void refreshTaskWorkspace(client, ownerId, true);
  } else if (pending.length) {
    void client.invalidateQueries(affected);
  }
}

export function refreshTaskWorkspace(
  client: QueryClient,
  ownerId: string,
  listsChanged: boolean,
) {
  const keys = listsChanged ? [taskItemsKey, taskListsKey] : [taskItemsKey];
  return Promise.all(
    keys.map((key) => {
      const filter = { queryKey: [...key, ownerId] };
      void client.cancelQueries(filter);
      return client.invalidateQueries(filter);
    }),
  );
}

export function applyCompletion(
  client: QueryClient,
  ownerId: string,
  id: string,
  completed: boolean,
  recurring: boolean,
  update: (task: TaskItem) => TaskItem = (task) => task,
) {
  void client.cancelQueries({
    queryKey: [...taskItemsKey, ownerId, "detail", id],
  });
  writeTask(
    client,
    ownerId,
    id,
    (task) => ({
      ...update(task),
      isCompleted: completed,
      completedAt: completed ? task.completedAt : null,
      completedBy: completed ? task.completedBy : null,
    }),
    recurring,
  );
  if (!recurring) {
    void refreshTask(client, ownerId, id);
  }
}

export async function refreshTask(
  client: QueryClient,
  ownerId: string,
  id: string,
) {
  const queryKey = [...taskItemsKey, ownerId, "detail", id];
  await client.cancelQueries({ queryKey });
  try {
    await client.fetchQuery({
      queryKey,
      queryFn: async ({ signal }) => {
        const items = await readTaskItems(signal, undefined, false, id);
        const [task] = items;
        if (task && !signal.aborted) {
          writeTask(client, ownerId, id, () => task);
        }
        return items;
      },
      retry: 1,
    });
  } catch (error) {
    if (!isCancelledError(error)) {
      await refreshTaskWorkspace(client, ownerId, false);
    }
  }
}
