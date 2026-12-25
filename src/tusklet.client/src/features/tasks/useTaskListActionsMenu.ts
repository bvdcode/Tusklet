import { useState } from "react";
import useRowActionsMenu from "../../shared/useRowActionsMenu";
import type { TaskList } from "./tasksApi";

function findListActionRow(target: EventTarget | null) {
  if (target instanceof Element) {
    const element = target.closest<HTMLElement>("[data-list-action-id]");
    const id = element?.dataset.listActionId;
    if (element && id) {
      return { id, element };
    }
  }
  return undefined;
}

export default function useTaskListActionsMenu(
  root: HTMLElement | null,
  lists: TaskList[],
) {
  const contextMenu = useRowActionsMenu(root, findListActionRow);
  const [menu, setMenu] = useState<{
    anchor: HTMLElement;
    listId: string;
  } | null>(null);
  const list = lists.find(
    (list) => list.id === (menu?.listId ?? contextMenu.target?.id),
  );

  return {
    list,
    anchor: menu?.anchor,
    position: menu ? undefined : contextMenu.target?.position,
    open: (listId: string, anchor: HTMLElement) => setMenu({ listId, anchor }),
    close: () => {
      setMenu(null);
      contextMenu.close();
    },
  };
}
