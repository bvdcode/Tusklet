import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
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

  const { mutate, isPending } = useMutation({
    meta: { errorTitle: "tasks.updateError" },
    scope: { id: `task-completion:${ownerId}` },
    mutationFn: ({
      task,
      isCompleted,
    }: {
      task: TaskRow;
      isCompleted: boolean;
      undo: boolean;
    }) => setTaskCompletion(task.id, isCompleted, taskRequest()),
    onSuccess: (_, { task, isCompleted, undo }) => {
      const itemsKey = [...taskItemsKey, ownerId];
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
      if (task.recurrence) {
        void queryClient.invalidateQueries({
          queryKey: [...taskListsKey, ownerId],
        });
      }
      return queryClient.invalidateQueries({ queryKey: itemsKey });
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

  return { changeCompletion, isPending };
}
