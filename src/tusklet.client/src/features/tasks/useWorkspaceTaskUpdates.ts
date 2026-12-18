import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  taskItemsKey,
  taskListsKey,
  updateTask,
  type TaskList,
  type UpdateTaskInput,
} from "./tasksApi";
import { updateCachedTask } from "./taskCache";
import type { TaskRow } from "./taskView";
import useTaskRequest from "./useTaskRequest";
import useTaskUndoNotice from "./useTaskUndoNotice";

export default function useWorkspaceTaskUpdates(
  ownerId: string,
  requestToken: string,
  { rows, currentTask }: { rows: TaskRow[]; currentTask?: TaskRow },
  lists: TaskList[],
  activeId: string | undefined,
  closeDetails: (id?: string) => void,
) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const request = useTaskRequest(requestToken);
  const notice = useTaskUndoNotice();

  function refreshMove() {
    return Promise.all(
      [taskItemsKey, taskListsKey].map((key) =>
        client.invalidateQueries({ queryKey: [...key, ownerId] }),
      ),
    );
  }

  const undoMove = useMutation({
    meta: { errorTitle: "tasks.updateError" },
    mutationFn: ({ id, from, to }: { id: string; from: string; to: string }) =>
      updateTask(id, { listId: from, expectedListId: to }, request()),
    onSettled: refreshMove,
  });

  function findTask(id: string) {
    return currentTask?.id === id
      ? currentTask
      : rows.find((task) => task.id === id);
  }

  return async (id: string, input: UpdateTaskInput) => {
    const task = input.listId ? findTask(id) : undefined;
    const targetId = input.listId;
    const targetName = lists.find((list) => list.id === targetId)?.name;
    if (task && targetId && targetName && task.listId !== targetId) {
      await updateTask(
        id,
        { ...input, expectedListId: task.listId },
        request(),
      );
      if (
        input.isArchived !== undefined ||
        (activeId && activeId !== targetId)
      ) {
        closeDetails(id);
      }
      await refreshMove();
      notice.show(
        id,
        t("tasks.movedToList", {
          title: task.title,
          list: targetName,
        }),
        () => undoMove.mutate({ id, from: task.listId, to: targetId }),
      );
      return;
    }

    await updateTask(id, input, request());
    const { isArchived, reminder, listId, expectedListId, ...fields } = input;
    if (isArchived !== undefined || listId || expectedListId) {
      closeDetails(id);
      await client.invalidateQueries({ queryKey: [...taskItemsKey, ownerId] });
      return;
    }
    updateCachedTask(client, ownerId, id, (item) => ({
      ...item,
      ...fields,
      ...(reminder && {
        reminderEnabled: reminder.at !== null,
        reminderAt: reminder.at ?? item.reminderAt,
      }),
    }));
  };
}
