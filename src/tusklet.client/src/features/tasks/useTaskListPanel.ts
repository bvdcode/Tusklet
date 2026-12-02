import { useMediaQuery } from "@mui/material";
import { useId, useState } from "react";
import { taskSidebarMedia } from "./taskWorkspaceStyles";

export default function useTaskListPanel() {
  const id = useId();
  const sidebar = useMediaQuery(taskSidebarMedia);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  if (sidebar && anchor) {
    setAnchor(null);
  }

  return { id, sidebar, anchor, setAnchor };
}
