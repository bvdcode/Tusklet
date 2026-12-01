import { useEffect, useState } from "react";

const longPressDuration = 500;
const longPressMovement = 10;

type RowActionsTarget = {
  id: string;
  position: { left: number; top: number };
};

type ActionRow = { id: string; element: HTMLElement };

export default function useRowActionsMenu(
  container: HTMLElement | null,
  findRow: (target: EventTarget | null) => ActionRow | undefined,
) {
  const [target, setTarget] = useState<RowActionsTarget | null>(null);

  useEffect(() => {
    if (!container) {
      return;
    }

    const document = container.ownerDocument;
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
      const row = findRow(event.target);
      if (!row) {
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
      const rect = row.element.getBoundingClientRect();
      const position =
        event.clientX || event.clientY
          ? { left: event.clientX, top: event.clientY }
          : { left: rect.left + rect.width / 2, top: rect.bottom };
      setTarget({ id: row.id, position });
    }

    function startPress(event: PointerEvent) {
      cancelPress();
      if (event.pointerType !== "touch" || !event.isPrimary) {
        return;
      }
      const row = findRow(event.target);
      if (!row) {
        return;
      }

      const { clientX: x, clientY: y, pointerId: id } = event;
      const timer = window.setTimeout(() => {
        cancelPress();
        if (row.element.isConnected && findRow(row.element)?.id === row.id) {
          suppressClick = true;
          setTarget({ id: row.id, position: { left: x, top: y } });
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

    function startGesture() {
      suppressClick = false;
    }

    container.addEventListener("contextmenu", handleContextMenu);
    container.addEventListener("pointerdown", startPress, { passive: true });
    container.addEventListener("pointermove", movePress, { passive: true });
    container.addEventListener("pointerup", cancelPress);
    container.addEventListener("pointercancel", cancelPress);
    container.addEventListener("scroll", cancelPress, { passive: true });
    document.addEventListener("pointerdown", startGesture, true);
    document.addEventListener("click", consumeLongPressClick, true);
    return () => {
      cancelPress();
      container.removeEventListener("contextmenu", handleContextMenu);
      container.removeEventListener("pointerdown", startPress);
      container.removeEventListener("pointermove", movePress);
      container.removeEventListener("pointerup", cancelPress);
      container.removeEventListener("pointercancel", cancelPress);
      container.removeEventListener("scroll", cancelPress);
      document.removeEventListener("pointerdown", startGesture, true);
      document.removeEventListener("click", consumeLongPressClick, true);
    };
  }, [container, findRow]);

  return { target, close: () => setTarget(null) };
}
