import type { DragEvent } from "react";
import "./taskDragPreview.css";

export const taskDragType = "application/x-tusklet-task";
export const taskListDragType = "application/x-tusklet-list";

export function taskDragOrigin(listId: string) {
  return `${taskDragType}-from-${listId.toLowerCase()}`;
}

export function setTaskDragPreview(event: DragEvent<HTMLElement>) {
  const row = event.currentTarget;
  const document = row.ownerDocument;
  const preview = document.createElement("div");
  preview.className = "task-drag-preview";
  preview.setAttribute("aria-hidden", "true");
  preview.inert = true;
  const clone = document.importNode(row, true);
  clone.removeAttribute("data-drop-placement");
  clone.removeAttribute("data-list-action-id");
  clone.removeAttribute("data-task-id");
  clone.removeAttribute("draggable");
  for (const element of clone.querySelectorAll("[id]")) {
    element.removeAttribute("id");
  }
  preview.append(clone);
  document.body.append(preview);
  const { left, top } = row.getBoundingClientRect();
  const { width, height } = preview.getBoundingClientRect();
  event.dataTransfer.setDragImage(
    preview,
    Math.max(0, Math.min(event.clientX - left, width)),
    Math.max(0, Math.min(event.clientY - top, height)),
  );
  requestAnimationFrame(() => preview.remove());
}

export function startTaskDrag(
  event: DragEvent<HTMLElement>,
  taskId: string,
  listId: string,
) {
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData(taskDragType, taskId);
  event.dataTransfer.setData(taskDragOrigin(listId), "");
  setTaskDragPreview(event);
}
