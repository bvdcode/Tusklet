import { useMediaQuery, useTheme } from "@mui/material";
import { useId, useState, type MouseEvent } from "react";
import type { TaskList } from "./tasksApi";
import { taskSidebarMedia } from "./taskWorkspaceStyles";

export default function useTaskListPanel(lists: TaskList[]) {
  const id = useId();
  const compact = useMediaQuery(useTheme().breakpoints.down("sm"));
  const wide = useMediaQuery(taskSidebarMedia);
  const sidebar = lists.length > 0 && wide;
  const [popup, setPopup] = useState<{
    anchor: HTMLElement;
    compact: boolean;
  } | null>(null);
  const [creating, setCreating] = useState(false);

  if (
    popup &&
    (popup.compact !== compact || sidebar || (!compact && !lists.length))
  ) {
    setPopup(null);
  }

  return {
    id,
    sidebar,
    compact,
    anchor: popup?.anchor ?? null,
    close: () => setPopup(null),
    creating,
    setCreating,
    openTaskCount: lists.reduce((sum, list) => sum + list.openTaskCount, 0),
    trigger: {
      "aria-haspopup": "dialog",
      "aria-expanded": popup !== null,
      "aria-controls": popup ? id : undefined,
      onClick: (event: MouseEvent<HTMLButtonElement>) =>
        setPopup({ anchor: event.currentTarget, compact }),
    } as const,
  };
}
