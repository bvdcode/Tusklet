import { Menu, MenuItem, type MenuProps } from "@mui/material";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TaskList } from "./tasksApi";

type Action = (list: TaskList) => void;

export default function TaskListActionsMenu({
  id,
  anchor,
  position,
  list,
  onClose,
  onLeave,
  onShare,
  onRename,
  onIcon,
  onDelete,
}: {
  id: string;
  anchor?: HTMLElement;
  position?: MenuProps["anchorPosition"];
  list: TaskList;
  onClose: () => void;
  onLeave: Action;
  onShare: Action;
  onRename: Action;
  onIcon: Action;
  onDelete: Action;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const selection = useRef<(() => void) | null>(null);
  function act(action: Action) {
    selection.current = () => action(list);
    setOpen(false);
  }
  function finish() {
    onClose();
    selection.current?.();
  }
  return (
    <Menu
      anchorEl={anchor}
      anchorReference={position ? "anchorPosition" : "anchorEl"}
      anchorPosition={position}
      open={open}
      onClose={() => setOpen(false)}
      slotProps={{ list: { id }, transition: { onExited: finish } }}
    >
      {list.isMember ? (
        <MenuItem onClick={() => act(onLeave)}>{t("sharing.leave")}</MenuItem>
      ) : (
        [
          <MenuItem key="share" onClick={() => act(onShare)}>
            {t("sharing.share")}
          </MenuItem>,
          <MenuItem key="rename" onClick={() => act(onRename)}>
            {t("taskLists.rename")}
          </MenuItem>,
          <MenuItem key="icon" onClick={() => act(onIcon)}>
            {t("taskLists.chooseIcon")}
          </MenuItem>,
          <MenuItem
            key="delete"
            sx={{ color: "error.main" }}
            onClick={() => act(onDelete)}
          >
            {t("tasks.deleteAction")}
          </MenuItem>,
        ]
      )}
    </Menu>
  );
}
