import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  createTaskStep,
  deleteTaskStep,
  renameTaskStep,
  setTaskStepCompletion,
  taskItemsKey,
  taskListsKey,
  type TaskItem,
} from "./tasksApi";
import { refreshTask, updateCachedTask } from "./taskCache";
import useTaskRequest from "./useTaskRequest";

type StepChange =
  | { type: "add"; title: string }
  | { type: "complete"; stepId: string; isCompleted: boolean }
  | { type: "rename"; stepId: string; title: string }
  | { type: "remove"; stepId: string };

type UpdateTask = (task: TaskItem) => TaskItem;

type ChecklistMutation = { change: StepChange; onApplied?: () => void };
type PendingChange = { change: StepChange; showProgress: boolean };

const progressDelayMs = 200;

export default function useTaskChecklist(
  taskId: string,
  ownerId: string,
  requestToken: string,
  isRecurring: boolean,
) {
  const queryClient = useQueryClient();
  const taskRequest = useTaskRequest(requestToken);
  const queryKey = [...taskItemsKey, ownerId];
  const [pendingChanges, setPendingChanges] = useState<PendingChange[]>([]);
  const [addedStepId, setAddedStepId] = useState<string>();
  const addInFlight = useRef(false);

  const mutation = useMutation({
    meta: { errorTitle: "tasks.checklist.updateError" },
    scope: { id: `task-steps:${taskId}` },
    onMutate: ({ change }: ChecklistMutation) => {
      setPendingChanges((current) => [
        ...current,
        { change, showProgress: false },
      ]);
      if (change.type === "complete") {
        return window.setTimeout(() => {
          setPendingChanges((current) =>
            current.map((item) =>
              item.change === change ? { ...item, showProgress: true } : item,
            ),
          );
        }, progressDelayMs);
      }
    },
    mutationFn: async ({ change }: ChecklistMutation): Promise<UpdateTask> => {
      const request = taskRequest();
      switch (change.type) {
        case "add": {
          const step = await createTaskStep(taskId, change.title, request);
          setAddedStepId(step.id);
          return (task) =>
            task.steps.some(({ id }) => id === step.id)
              ? task
              : { ...task, steps: [...task.steps, step] };
        }
        case "complete": {
          const { taskCompleted } = await setTaskStepCompletion(
            taskId,
            change.stepId,
            change.isCompleted,
            request,
          );
          if (taskCompleted) {
            if (isRecurring) {
              await Promise.all([
                queryClient.invalidateQueries({
                  queryKey: [...taskListsKey, ownerId],
                }),
                queryClient.invalidateQueries({ queryKey }),
              ]);
            } else {
              await refreshTask(queryClient, ownerId, taskId);
            }
          }
          return (task) => ({
            ...task,
            isCompleted: task.isCompleted || taskCompleted,
            steps: task.steps.map((step) =>
              step.id === change.stepId
                ? { ...step, isCompleted: change.isCompleted }
                : step,
            ),
          });
        }
        case "rename":
          await renameTaskStep(taskId, change.stepId, change.title, request);
          return (task) => ({
            ...task,
            steps: task.steps.map((step) =>
              step.id === change.stepId
                ? { ...step, title: change.title }
                : step,
            ),
          });
        case "remove":
          await deleteTaskStep(taskId, change.stepId, request);
          return (task) => ({
            ...task,
            steps: task.steps.filter(({ id }) => id !== change.stepId),
          });
      }
    },
    onSuccess: (update, { onApplied }) => {
      updateCachedTask(queryClient, ownerId, taskId, update);
      onApplied?.();
    },
    onSettled: (_update, _error, { change }, progressTimer) => {
      window.clearTimeout(progressTimer);
      if (change.type === "add") {
        addInFlight.current = false;
      }
      setPendingChanges((current) =>
        current.filter((item) => item.change !== change),
      );
    },
  });

  function stepPending(stepId: string) {
    const changes = pendingChanges.filter(
      ({ change }) => "stepId" in change && change.stepId === stepId,
    );
    return {
      completion: changes.find(({ change }) => change.type === "complete"),
      removing: changes.some(({ change }) => change.type === "remove"),
      renaming: changes.some(({ change }) => change.type === "rename"),
    };
  }

  return {
    mutate: (change: StepChange, onApplied?: () => void) => {
      if (change.type === "add") {
        if (addInFlight.current) {
          return;
        }
        addInFlight.current = true;
      }
      mutation.mutate({ change, onApplied });
    },
    adding: pendingChanges.some(({ change }) => change.type === "add"),
    stepPending,
    addedStepId,
  };
}
