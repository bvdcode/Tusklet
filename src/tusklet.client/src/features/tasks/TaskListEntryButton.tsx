import PeopleOutlineRounded from "@mui/icons-material/PeopleOutlineRounded";
import { ListItemButton, ListItemText } from "@mui/material";
import { useLayoutEffect, useRef, type MouseEventHandler } from "react";
import { useTranslation } from "react-i18next";
import TaskListGlyph from "./TaskListGlyph";
import TaskListNameEditor from "./TaskListNameEditor";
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
  const { t } = useTranslation();
  const row = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);
  const count = list.taskCount
    ? t("tasks.statusGroupTitle", { status: "", taskCount: list.taskCount })
    : "";
  const label = list.name + count;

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
      title={editing ? undefined : label}
      onClick={editing ? undefined : onSelect}
      onDoubleClick={editing || list.isMember ? undefined : onRename}
    >
      <TaskListGlyph icon={list.icon} color={list.color} />
      <ListItemText
        primary={
          editing ? (
            <TaskListNameEditor
              name={list.name}
              count={count}
              saving={saving}
              onSave={onSave}
              onCancel={onCancel}
              onReturnFocus={() => {
                returnFocus.current = true;
              }}
            />
          ) : (
            label
          )
        }
        slotProps={{ primary: { noWrap: true } }}
        sx={{ minWidth: 0 }}
      />
      {list.isShared && (
        <PeopleOutlineRounded
          fontSize="small"
          titleAccess={t("sharing.shared")}
          sx={{ marginInlineStart: 1, flexShrink: 0 }}
        />
      )}
    </ListItemButton>
  );
}
