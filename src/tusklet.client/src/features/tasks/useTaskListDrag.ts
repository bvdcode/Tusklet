import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type DragEvent } from "react";
import {
  setTaskDragPreview,
  taskDragOrigin,
  taskDragType,
  taskListDragType,
} from "./taskDrag";
import {
  reorderTaskList,
  taskItemsKey,
  taskListsKey,
  type TaskList,
} from "./tasksApi";
import useTaskRequest from "./useTaskRequest";

type Drop = { listId: string; placement: "before" | "after" | "move" };

export default function useTaskListDrag(
  ownerId: string,
  requestToken: string,
  onTaskDrop?: (taskId: string, listId: string) => Promise<void>,
) {
  const client = useQueryClient();
  const request = useTaskRequest(requestToken);
  const draggingList = useRef<string | null>(null);
  const [hover, setHover] = useState<Drop | null>(null);

  const reorder = useMutation({
    meta: { errorTitle: "taskLists.reorderError" },
    mutationFn: (input: { id: string; targetId: string; before: boolean }) =>
      reorderTaskList(input.id, input.targetId, input.before, request()),
    onSettled: () =>
      Promise.all(
        [taskListsKey, taskItemsKey].map((key) =>
          client.invalidateQueries({ queryKey: [...key, ownerId] }),
        ),
      ),
  });

  const moveTask = useMutation({
    meta: { errorTitle: "tasks.updateError" },
    mutationFn: (input: { taskId: string; listId: string }) =>
      onTaskDrop?.(input.taskId, input.listId) ?? Promise.resolve(),
  });

  function placement(event: DragEvent<HTMLElement>, list: TaskList) {
    if (list.isMember) {
      return null;
    }

    const { types } = event.dataTransfer;
    if (
      onTaskDrop &&
      types.includes(taskDragType) &&
      !types.includes(taskDragOrigin(list.id))
    ) {
      return "move";
    }
    if (
      !reorder.isPending &&
      types.includes(taskListDragType) &&
      draggingList.current &&
      draggingList.current !== list.id
    ) {
      const rect = event.currentTarget.getBoundingClientRect();
      return event.clientY < rect.top + rect.height / 2 ? "before" : "after";
    }
    return null;
  }

  function bindings(list: TaskList) {
    return {
      draggable: !list.isMember && !reorder.isPending,
      "data-drop-placement":
        hover?.listId === list.id ? hover.placement : undefined,
      onDragStart: (event: DragEvent<HTMLElement>) => {
        if (event.target instanceof Element && event.target.closest("button")) {
          event.preventDefault();
          return;
        }
        draggingList.current = list.id;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData(taskListDragType, list.id);
        setTaskDragPreview(event);
      },
      onDragEnd: () => {
        draggingList.current = null;
        setHover(null);
      },
      onDragOver: (event: DragEvent<HTMLElement>) => {
        const next = placement(event, list);
        if (next) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          setHover((current) =>
            current?.listId === list.id && current.placement === next
              ? current
              : { listId: list.id, placement: next },
          );
        }
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setHover((current) => (current?.listId === list.id ? null : current));
        }
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        const target = placement(event, list);
        setHover(null);
        switch (target) {
          case null:
            break;
          case "move": {
            event.preventDefault();
            const taskId = event.dataTransfer.getData(taskDragType);
            if (taskId) {
              moveTask.mutate({ taskId, listId: list.id });
            }
            break;
          }
          case "before":
          case "after": {
            event.preventDefault();
            const id = event.dataTransfer.getData(taskListDragType);
            if (id && id === draggingList.current) {
              reorder.mutate({
                id,
                targetId: list.id,
                before: target === "before",
              });
            }
            break;
          }
        }
      },
    };
  }

  return bindings;
}
