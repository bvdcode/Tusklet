import PeopleOutlineRounded from "@mui/icons-material/PeopleOutlineRounded";
import { ListItemButton, ListItemText, Typography } from "@mui/material";
import { useLayoutEffect, useRef, type MouseEventHandler } from "react";
import { useTranslation } from "react-i18next";
import TaskListGlyph from "./TaskListGlyph";
import TaskListNameEditor from "./TaskListNameEditor";
import { taskListCount } from "./taskListActionStyles";
import type { TaskList } from "./tasksApi";

export default function TaskListEntryButton({
  list,
  selected,
  editing,
  saving,
  onSelect,
  onRename,
  onSave,
  onCancel,
}: {
  list: TaskList;
  selected: boolean;
  editing: boolean;
  saving: boolean;
  onSelect: MouseEventHandler<HTMLDivElement>;
  onRename: () => void;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const row = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);

  useLayoutEffect(() => {
    if (!editing && returnFocus.current) {
      returnFocus.current = false;
      row.current?.focus();
    }
  }, [editing]);

  return (
    <ListItemButton
      component="div"
      ref={row}
      role={editing ? "presentation" : "button"}
      tabIndex={editing ? -1 : undefined}
      disableRipple={editing}
      selected={selected}
      aria-pressed={editing ? undefined : selected}
      title={editing ? undefined : list.name}
      onClick={editing ? undefined : onSelect}
      onDoubleClick={editing || list.isMember ? undefined : onRename}
    >
      <TaskListGlyph icon={list.icon} color={list.color} />
      <ListItemText
        primary={
          editing ? (
            <TaskListNameEditor
              name={list.name}
              saving={saving}
              onSave={onSave}
              onCancel={onCancel}
              onReturnFocus={() => {
                returnFocus.current = true;
              }}
            />
          ) : (
            list.name
          )
        }
        slotProps={{ primary: { noWrap: true } }}
        sx={{ flexGrow: 0 }}
      />
      {list.isShared && (
        <PeopleOutlineRounded
          titleAccess={t("sharing.shared")}
          sx={{
            color: "text.secondary",
            fontSize: 16,
            marginInlineStart: 0.75,
            flexShrink: 0,
          }}
        />
      )}
      {list.openTaskCount > 0 && (
        <Typography
          component="span"
          variant="caption"
          color="textSecondary"
          sx={taskListCount}
        >
          {list.openTaskCount.toLocaleString(i18n.resolvedLanguage)}
        </Typography>
      )}
    </ListItemButton>
  );
}
