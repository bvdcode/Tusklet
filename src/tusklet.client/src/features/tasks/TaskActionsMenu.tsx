import ArchiveOutlined from "@mui/icons-material/ArchiveOutlined";
import DateRangeOutlined from "@mui/icons-material/DateRangeOutlined";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import DoneRounded from "@mui/icons-material/DoneRounded";
import EventOutlined from "@mui/icons-material/EventOutlined";
import StarBorderRounded from "@mui/icons-material/StarBorderRounded";
import StarRounded from "@mui/icons-material/StarRounded";
import TodayOutlined from "@mui/icons-material/TodayOutlined";
import UndoRounded from "@mui/icons-material/UndoRounded";
import UnarchiveOutlined from "@mui/icons-material/UnarchiveOutlined";
import {
  Divider,
  Fade,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
} from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useUserPreferences } from "../accounts/userPreferences";
import { getShortcutDate } from "./taskDueDate";
import type { UpdateTaskInput } from "./tasksApi";
import type { TaskRow } from "./taskView";
import type { ChangeTaskCompletion } from "./useTaskCompletion";

const dates = [
  {
    shortcut: "today",
    label: "tasks.dueDateShortcuts.today",
    Icon: TodayOutlined,
  },
  {
    shortcut: "tomorrow",
    label: "tasks.dueDateShortcuts.tomorrow",
    Icon: EventOutlined,
  },
  {
    shortcut: "week",
    label: "tasks.quickActions.nextWeek",
    Icon: DateRangeOutlined,
  },
] as const;

export default function TaskActionsMenu({
  task,
  position,
  changing,
  onClose,
  onCompletionChange,
  onUpdate,
  onDelete,
}: {
  task: TaskRow | undefined;
  position: { left: number; top: number } | undefined;
  changing: boolean;
  onClose: () => void;
  onCompletionChange: ChangeTaskCompletion;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
  onDelete: (task: TaskRow) => void;
}) {
  const { t } = useTranslation();
  const { preferences } = useUserPreferences();
  const update = useMutation({
    meta: { errorTitle: "tasks.updateError" },
    mutationFn: ({ id, input }: { id: string; input: UpdateTaskInput }) =>
      onUpdate(id, input),
  });

  if (!task || !position) {
    return null;
  }

  const CompletionIcon = task.isCompleted ? UndoRounded : DoneRounded;
  const ImportanceIcon = task.isImportant ? StarRounded : StarBorderRounded;
  const isArchived = task.archivedAt != null;
  const ArchiveIcon = isArchived ? UnarchiveOutlined : ArchiveOutlined;
  const patch = (input: UpdateTaskInput) => {
    onClose();
    update.mutate({ id: task.id, input });
  };

  return (
    <Menu
      open
      anchorReference="anchorPosition"
      anchorPosition={position}
      onClose={onClose}
      disableScrollLock
      slots={{ transition: Fade }}
      slotProps={{ list: { "aria-label": t("tasks.quickActions.title") } }}
    >
      <MenuItem
        disabled={changing}
        onClick={() => {
          onClose();
          onCompletionChange(task, !task.isCompleted);
        }}
      >
        <ListItemIcon>
          <CompletionIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText
          primary={t(
            task.isCompleted
              ? "tasks.quickActions.reopen"
              : "tasks.quickActions.complete",
          )}
        />
      </MenuItem>
      <MenuItem
        disabled={update.isPending}
        onClick={() => patch({ isImportant: !task.isImportant })}
      >
        <ListItemIcon>
          <ImportanceIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText
          primary={t(
            task.isImportant
              ? "tasks.quickActions.unmarkImportant"
              : "tasks.quickActions.markImportant",
          )}
        />
      </MenuItem>
      <Divider component="li" />
      {dates.map(({ shortcut, label, Icon }) => {
        const dueDate = getShortcutDate(shortcut, preferences.timeZone);
        return (
          <MenuItem
            key={shortcut}
            disabled={update.isPending || task.dueDate === dueDate}
            onClick={() => patch({ dueDate })}
          >
            <ListItemIcon>
              <Icon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary={t(label)} />
          </MenuItem>
        );
      })}
      <Divider component="li" />
      <MenuItem
        disabled={update.isPending}
        onClick={() => patch({ isArchived: !isArchived })}
      >
        <ListItemIcon>
          <ArchiveIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText
          primary={t(
            isArchived ? "tasks.restoreFromArchive" : "tasks.archiveAction",
          )}
        />
      </MenuItem>
      <MenuItem
        sx={{ color: "error.main" }}
        onClick={() => {
          onClose();
          onDelete(task);
        }}
      >
        <ListItemIcon sx={{ color: "inherit" }}>
          <DeleteOutlineRounded fontSize="small" />
        </ListItemIcon>
        <ListItemText primary={t("tasks.deleteAction")} />
      </MenuItem>
    </Menu>
  );
}
