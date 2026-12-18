import { queryOptions } from "@tanstack/react-query";
import { readTaskLists, taskListsKey, type TaskList } from "./tasksApi";

export function isPersonalTaskList(list: TaskList) {
  return !list.isInbox && !list.isMember && !list.isShared;
}

export function taskListsQuery(ownerId: string) {
  return queryOptions({
    queryKey: [...taskListsKey, ownerId],
    queryFn: ({ signal }) => readTaskLists(signal),
    retry: false,
  });
}
