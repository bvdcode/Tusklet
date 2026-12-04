import DoneRounded from "@mui/icons-material/DoneRounded";
import UndoRounded from "@mui/icons-material/UndoRounded";
import {
  Box,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
} from "@mui/material";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useUserPreferences } from "../accounts/userPreferences";
import type { TaskRow } from "./taskView";
import type { ChangeTaskCompletion } from "./useTaskCompletion";

export default function TaskStatus({
  task,
  showCompletionAuthor,
  pending,
  onChange,
}: {
  task: TaskRow;
  showCompletionAuthor: boolean;
  pending: boolean;
  onChange: ChangeTaskCompletion;
}) {
  const { t, i18n } = useTranslation();
  const { preferences } = useUserPreferences();
  const completedAt = task.isCompleted ? task.completedAt : null;
  const completedBy =
    showCompletionAuthor && completedAt ? task.completedBy : null;
  const completionId = useId();
  const completionTime = completedAt
    ? new Intl.DateTimeFormat(i18n.resolvedLanguage, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: preferences.timeZone,
      }).format(new Date(completedAt))
    : null;
  const status = task.isCompleted
    ? "Completed"
    : (task.progress ?? "NotStarted");
  const action = t(task.isCompleted ? "tasks.reopen" : "tasks.complete", {
    title: task.title,
  });
  const Icon = task.isCompleted ? UndoRounded : DoneRounded;

  return (
    <ListItem disablePadding>
      <ListItemButton
        aria-label={action}
        aria-describedby={completionTime ? completionId : undefined}
        title={action}
        disabled={pending}
        onClick={() => onChange(task, !task.isCompleted)}
      >
        <ListItemText
          primary={t("tasks.status")}
          secondary={
            <Stack
              component="span"
              direction="row"
              sx={{ alignItems: "center", gap: 0.5, minWidth: 0 }}
            >
              <span id={completionId}>
                {t(`tasks.progress.${status}`)}
                {completionTime && completedAt && (
                  <>
                    {" · "}
                    <time dateTime={completedAt}>{completionTime}</time>
                  </>
                )}
                {completedBy && (
                  <Box component="span" sx={{ display: "block" }}>
                    {t("notification.taskCompletedBy", { name: completedBy })}
                  </Box>
                )}
              </span>
              <Icon fontSize="small" color="action" sx={{ flexShrink: 0 }} />
            </Stack>
          }
        />
      </ListItemButton>
    </ListItem>
  );
}
