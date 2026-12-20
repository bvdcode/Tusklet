import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { applyCompletion } from "./taskCache";
import TaskCompletionSound from "./TaskCompletionSound";
import { setTaskCompletion } from "./tasksApi";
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
    onSuccess: (_, { task, isCompleted, undo }) => {
      applyCompletion(
        queryClient,
        ownerId,
        task.id,
        isCompleted,
        !!task.recurrence,
      );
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
