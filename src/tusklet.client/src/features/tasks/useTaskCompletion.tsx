import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { refreshTask } from "./taskCache";
import TaskCompletionSound from "./TaskCompletionSound";
import { setTaskCompletion, taskItemsKey, taskListsKey } from "./tasksApi";
import type { TaskRow } from "./taskView";
import useTaskRequest from "./useTaskRequest";
import useTaskUndoNotice from "./useTaskUndoNotice";

export type ChangeTaskCompletion = (
  task: TaskRow,
  isCompleted: boolean,
) => void;

export default function useTaskCompletion(
  ownerId: string,
  requestToken: string,
) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const taskRequest = useTaskRequest(requestToken);
  const { dismiss, show } = useTaskUndoNotice();
  const sound = useRef(new TaskCompletionSound());
  const mounted = useRef(false);

  useEffect(() => {
    const completionSound = sound.current;
    mounted.current = true;
    return () => {
      mounted.current = false;
      completionSound.close();
    };
  }, []);

  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const { mutate } = useMutation({
    meta: { errorTitle: "tasks.updateError" },
    onMutate: ({ task }) => setPendingIds((ids) => [...ids, task.id]),
    onSettled: (_, _error, { task }) =>
      setPendingIds((ids) => ids.filter((id) => id !== task.id)),
    mutationFn: ({
      task,
      isCompleted,
    }: {
      task: TaskRow;
      isCompleted: boolean;
      undo: boolean;
    }) => setTaskCompletion(task.id, isCompleted, taskRequest()),
    onSuccess: async (_, { task, isCompleted, undo }) => {
      if (mounted.current && !undo) {
        if (isCompleted) {
          void sound.current.play();
        }
        show(
          task.id,
          t(isCompleted ? "tasks.markedComplete" : "tasks.markedReopened", {
            title: task.title,
          }),
          () => mutate({ task, isCompleted: !isCompleted, undo: true }),
        );
      }
      if (!task.recurrence) {
        return refreshTask(queryClient, ownerId, task.id);
      }
      await Promise.all(
        [taskItemsKey, taskListsKey].map((key) =>
          queryClient.invalidateQueries({ queryKey: [...key, ownerId] }),
        ),
      );
    },
  });

  const changeCompletion: ChangeTaskCompletion = useCallback(
    (task, isCompleted) => {
      if (isCompleted) {
        sound.current.prepare();
      }
      dismiss(task.id);
      mutate({ task, isCompleted, undo: false });
    },
    [dismiss, mutate],
  );

  return { changeCompletion, pendingIds };
}
