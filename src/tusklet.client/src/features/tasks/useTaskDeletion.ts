import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  deleteTask,
  taskDraftsKey,
  taskItemsKey,
  taskListsKey,
  type TaskItem,
} from "./tasksApi";
import { withoutDraft } from "./taskCache";
import { stepDraftsKey } from "./useStepDrafts";
import type { TaskRow } from "./taskView";
import useTaskRequest from "./useTaskRequest";

export default function useTaskDeletion(
  ownerId: string,
  requestToken: string,
  onDeleted: (id: string) => void,
) {
  const queryClient = useQueryClient();
  const taskRequest = useTaskRequest(requestToken);
  const [task, setTask] = useState<TaskRow | null>(null);
  const deletion = useMutation({
    meta: { errorTitle: "tasks.deleteError" },
    mutationFn: (target: TaskRow) => deleteTask(target.id, taskRequest()),
    onSuccess: async (_, target) => {
      const queryKey = [...taskItemsKey, ownerId];
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueriesData<TaskItem[]>({ queryKey }, (items) =>
        items?.filter(({ id }) => id !== target.id),
      );
      setTask(null);
      onDeleted(target.id);
      queryClient.removeQueries({
        queryKey: stepDraftsKey(`${ownerId}:${target.id}`),
      });
      queryClient.setQueriesData(
        { queryKey: taskDraftsKey },
        withoutDraft(`${ownerId}:${target.id}`),
      );
      await queryClient.invalidateQueries({
        queryKey: [...taskListsKey, ownerId],
      });
    },
  });

  return {
    task,
    saving: deletion.isPending,
    open: (target: TaskRow) => {
      deletion.reset();
      setTask(target);
    },
    close: () => {
      if (!deletion.isPending) {
        setTask(null);
      }
    },
    confirm: () => {
      if (task && !deletion.isPending) {
        deletion.mutate(task);
      }
    },
  };
}
