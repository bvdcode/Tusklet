import useRowActionsMenu from "../../shared/useRowActionsMenu";

function findTaskActionRow(target: EventTarget | null) {
  if (target instanceof Element) {
    const element = target
      .closest("li[data-item-index]")
      ?.querySelector<HTMLElement>("[data-task-id]");
    const id = element?.dataset.taskId;
    if (element && id) {
      return { id, element };
    }
  }
  return undefined;
}

export default function useTaskActionsMenu(scroller: HTMLElement) {
  const { target, close } = useRowActionsMenu(scroller, findTaskActionRow);
  return {
    target: target && { taskId: target.id, position: target.position },
    close,
  };
}
