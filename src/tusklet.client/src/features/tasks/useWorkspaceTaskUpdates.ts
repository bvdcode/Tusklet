import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  taskItemsKey,
  taskListsKey,
  updateTask,
  type TaskList,
  type UpdateTaskInput,
} from "./tasksApi";
import type { TaskRow } from "./taskView";
import useTaskRequest from "./useTaskRequest";
import useTaskUndoNotice from "./useTaskUndoNotice";

export default function useWorkspaceTaskUpdates(
  ownerId: string,
  requestToken: string,
  findTask: (id: string) => TaskRow | undefined,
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

  return async (id: string, input: UpdateTaskInput) => {
    const task = input.listId ? findTask(id) : undefined;
    const target = lists.find((list) => list.id === input.listId);
    if (task && target && task.listId !== target.id) {
      await updateTask(
        id,
        { ...input, expectedListId: task.listId },
        request(),
      );
      if (input.isArchived !== undefined || (activeId && activeId !== target.id)) {
        closeDetails(id);
      }
      await refreshMove();
      notice.show(
        id,
        t("tasks.movedToList", {
          title: task.title,
          list: target.isInbox ? t("tasks.inbox") : target.name,
        }),
        () => undoMove.mutate({ id, from: task.listId, to: target.id }),
      );
      return;
    }

    await updateTask(id, input, request());
    if (input.isArchived !== undefined) {
      closeDetails(id);
    }
    await client.invalidateQueries({ queryKey: [...taskItemsKey, ownerId] });
  };
}
