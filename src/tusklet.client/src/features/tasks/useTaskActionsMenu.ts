import { useEffect, useState } from "react";

const longPressDuration = 500;
const longPressMovement = 10;

type TaskActionsTarget = {
  taskId: string;
  position: { left: number; top: number };
};

function taskButton(target: EventTarget | null) {
  if (target instanceof Element) {
    return target
      .closest("li[data-item-index]")
      ?.querySelector<HTMLElement>("[data-task-id]");
  }
  return undefined;
}

export default function useTaskActionsMenu(scroller: HTMLElement) {
  const [target, setTarget] = useState<TaskActionsTarget | null>(null);

  useEffect(() => {
    let pending:
      { id: number; x: number; y: number; timer: number } | undefined;
    let suppressClick = false;

    function cancelPress() {
      if (pending) {
        window.clearTimeout(pending.timer);
        pending = undefined;
      }
    }

    function handleContextMenu(event: MouseEvent) {
      const button = taskButton(event.target);
      const taskId = button?.dataset.taskId;
      if (!button || !taskId) {
        return;
      }
      event.preventDefault();
      if (
        pending ||
        suppressClick ||
        ("pointerType" in event && event.pointerType === "touch")
      ) {
        return;
      }
      const rect = button.getBoundingClientRect();
      const position =
        event.clientX || event.clientY
          ? { left: event.clientX, top: event.clientY }
          : { left: rect.left + rect.width / 2, top: rect.bottom };
      setTarget({ taskId, position });
    }

    function startPress(event: PointerEvent) {
      cancelPress();
      suppressClick = false;
      if (event.pointerType !== "touch" || !event.isPrimary) {
        return;
      }
      const button = taskButton(event.target);
      const taskId = button?.dataset.taskId;
      if (!button || !taskId) {
        return;
      }

      const { clientX: x, clientY: y, pointerId: id } = event;
      const timer = window.setTimeout(() => {
        cancelPress();
        if (button.isConnected && button.dataset.taskId === taskId) {
          suppressClick = true;
          setTarget({ taskId, position: { left: x, top: y } });
        }
      }, longPressDuration);
      pending = { id, x, y, timer };
    }

    function movePress(event: PointerEvent) {
      if (
        pending?.id === event.pointerId &&
        Math.hypot(event.clientX - pending.x, event.clientY - pending.y) >
          longPressMovement
      ) {
        cancelPress();
      }
    }

    function consumeLongPressClick(event: MouseEvent) {
      if (suppressClick && event.detail > 0) {
        suppressClick = false;
        event.preventDefault();
        event.stopPropagation();
      }
    }

    scroller.addEventListener("contextmenu", handleContextMenu);
    scroller.addEventListener("pointerdown", startPress, { passive: true });
    scroller.addEventListener("pointermove", movePress, { passive: true });
    scroller.addEventListener("pointerup", cancelPress);
    scroller.addEventListener("pointercancel", cancelPress);
    scroller.addEventListener("scroll", cancelPress, { passive: true });
    scroller.addEventListener("click", consumeLongPressClick, true);
    return () => {
      cancelPress();
      scroller.removeEventListener("contextmenu", handleContextMenu);
      scroller.removeEventListener("pointerdown", startPress);
      scroller.removeEventListener("pointermove", movePress);
      scroller.removeEventListener("pointerup", cancelPress);
      scroller.removeEventListener("pointercancel", cancelPress);
      scroller.removeEventListener("scroll", cancelPress);
      scroller.removeEventListener("click", consumeLongPressClick, true);
    };
  }, [scroller]);

  return { target, close: () => setTarget(null) };
}
