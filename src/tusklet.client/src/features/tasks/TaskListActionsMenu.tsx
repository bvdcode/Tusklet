import { Menu, MenuItem, type MenuProps } from "@mui/material";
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
  onColor,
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
  onColor: Action;
  onDelete: Action;
}) {
  const { t } = useTranslation();
  function act(action: Action) {
    onClose();
    action(list);
  }
  return (
    <Menu
      anchorEl={anchor}
      anchorReference={position ? "anchorPosition" : "anchorEl"}
      anchorPosition={position}
      open
      onClose={onClose}
      slotProps={{ list: { id } }}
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
          <MenuItem key="color" onClick={() => act(onColor)}>
            {t("taskLists.chooseColor")}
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
