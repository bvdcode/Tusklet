import type { DragEvent } from "react";

export const taskDragType = "application/x-tusklet-task";
export const taskListDragType = "application/x-tusklet-list";

export function taskDragOrigin(listId: string) {
  return `${taskDragType}-from-${listId.toLowerCase()}`;
}

export function startTaskDrag(
  event: DragEvent,
  taskId: string,
  listId: string,
) {
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData(taskDragType, taskId);
  event.dataTransfer.setData(taskDragOrigin(listId), "");
}
