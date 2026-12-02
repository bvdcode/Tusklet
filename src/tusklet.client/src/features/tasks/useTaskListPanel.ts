import { useMediaQuery } from "@mui/material";
import { useId, useState } from "react";
import { taskSidebarMedia } from "./taskWorkspaceStyles";

export default function useTaskListPanel(available: boolean) {
  const id = useId();
  const wide = useMediaQuery(taskSidebarMedia);
  const sidebar = available && wide;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [creating, setCreating] = useState(false);

  if ((!available || sidebar) && anchor) {
    setAnchor(null);
  }

  return { id, sidebar, anchor, setAnchor, creating, setCreating };
}
