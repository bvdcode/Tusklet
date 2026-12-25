import PeopleOutlineRounded from "@mui/icons-material/PeopleOutlineRounded";
import {
  IconButton,
  ListItemButton,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import { useId, useLayoutEffect, useRef, type MouseEventHandler } from "react";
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
  onShare,
  onRename,
  onSave,
  onCancel,
}: {
  list: TaskList;
  selected: boolean;
  editing: boolean;
  saving: boolean;
  onSelect: MouseEventHandler<HTMLDivElement>;
  onShare: () => void;
  onRename: () => void;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const nameId = useId();
  const countId = useId();
  const showCount = list.openTaskCount > 0;
  const row = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);

  useLayoutEffect(() => {
    if (!editing && returnFocus.current) {
      returnFocus.current = false;
      row.current?.focus();
    }
  }, [editing]);

  return (
    <>
      <ListItemButton
        component="div"
        ref={row}
        role={editing ? "presentation" : "button"}
        tabIndex={editing ? -1 : undefined}
        disableRipple={editing}
        selected={selected}
        aria-labelledby={showCount ? `${nameId} ${countId}` : nameId}
        aria-pressed={editing ? undefined : selected}
        title={editing ? undefined : list.name}
        onClick={editing ? undefined : onSelect}
        onDoubleClick={editing || list.isMember ? undefined : onRename}
        sx={{ position: "absolute", inset: 0 }}
      />
      <Stack
        direction="row"
        sx={{
          width: "100%",
          minWidth: 0,
          position: "relative",
          alignItems: "center",
          pointerEvents: editing ? "auto" : "none",
        }}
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
          slotProps={{ primary: { id: nameId, noWrap: true } }}
          sx={{ flexGrow: 0 }}
        />
        {list.isShared && (
          <IconButton
            aria-label={t("sharing.title")}
            aria-describedby={nameId}
            aria-haspopup="dialog"
            title={t("sharing.title")}
            disabled={editing || saving}
            onClick={onShare}
            sx={{
              color: "text.secondary",
              pointerEvents: "auto",
              m: -1,
              marginInlineStart: -0.25,
            }}
          >
            <PeopleOutlineRounded sx={{ fontSize: 16 }} />
          </IconButton>
        )}
        {showCount && (
          <Typography
            id={countId}
            component="span"
            variant="caption"
            color="textSecondary"
            sx={taskListCount}
          >
            {list.openTaskCount.toLocaleString(i18n.resolvedLanguage)}
          </Typography>
        )}
      </Stack>
    </>
  );
}
