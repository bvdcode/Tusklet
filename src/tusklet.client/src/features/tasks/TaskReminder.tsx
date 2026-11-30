import NotificationsActiveOutlined from "@mui/icons-material/NotificationsActiveOutlined";
import NotificationsNoneOutlined from "@mui/icons-material/NotificationsNoneOutlined";
import {
  Button,
  DialogActions,
  DialogContent,
  ListItem,
  ListItemButton,
  ListItemText,
  Popover,
  Stack,
  TextField,
  useTheme,
} from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useUserPreferences } from "../accounts/userPreferences";
import {
  parseReminder,
  reminderInputFormat,
  suggestedReminder,
} from "./taskReminderTime";
import type { UpdateTaskInput } from "./tasksApi";
import type { TaskRow } from "./taskView";

export default function TaskReminder({
  task,
  onUpdate,
}: {
  task: TaskRow;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const {
    preferences: { timeZone },
  } = useUserPreferences();
  const edge = useTheme().direction === "rtl" ? "left" : "right";
  const [editor, setEditor] = useState<{
    anchor: HTMLElement;
    value: string;
  } | null>(null);
  const active = task.reminderEnabled === true && task.reminderAt !== null;
  const saved = task.reminderAt
    ? new Intl.DateTimeFormat(i18n.resolvedLanguage, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone,
      }).format(new Date(task.reminderAt))
    : null;
  const update = useMutation({
    meta: { errorTitle: "tasks.updateError" },
    mutationFn: (at: string | null) =>
      onUpdate(task.id, { reminder: { at, timeZone } }),
    onSuccess: () => setEditor(null),
  });
  const selected = editor && parseReminder(editor.value, timeZone);

  return (
    <ListItem disablePadding>
      <ListItemButton
        disabled={update.isPending}
        aria-haspopup={active ? "dialog" : undefined}
        aria-expanded={active ? editor !== null : undefined}
        onClick={({ currentTarget }) => {
          const suggested = suggestedReminder(
            task.dueDate,
            task.reminderAt,
            timeZone,
          );
          if (active) {
            setEditor({
              anchor: currentTarget,
              value: suggested.format(reminderInputFormat),
            });
          } else {
            update.mutate(suggested.toISOString());
          }
        }}
      >
        <ListItemText
          primary={t("tasks.reminder")}
          secondary={
            <Stack
              component="span"
              direction="row"
              sx={{ alignItems: "center", gap: 0.75 }}
            >
              <span>
                {active
                  ? saved
                  : [t("tasks.reminderOff"), saved].filter(Boolean).join(" · ")}
              </span>
              {active ? (
                <NotificationsActiveOutlined
                  fontSize="small"
                  color="primary"
                  sx={{ flexShrink: 0 }}
                />
              ) : (
                <NotificationsNoneOutlined
                  fontSize="small"
                  color="action"
                  sx={{ flexShrink: 0 }}
                />
              )}
            </Stack>
          }
        />
      </ListItemButton>
      {editor && (
        <Popover
          open
          anchorEl={editor.anchor}
          onClose={update.isPending ? undefined : () => setEditor(null)}
          disableScrollLock
          anchorOrigin={{ vertical: "bottom", horizontal: edge }}
          transformOrigin={{ vertical: "top", horizontal: edge }}
          slotProps={{
            paper: {
              role: "dialog",
              "aria-label": t("tasks.reminder"),
              sx: { backgroundImage: "none" },
            },
          }}
        >
          <DialogContent sx={{ pb: 1.5 }}>
            <TextField
              fullWidth
              size="small"
              type="datetime-local"
              value={editor.value}
              label={t("tasks.reminder")}
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { dir: "ltr" },
              }}
              disabled={update.isPending}
              onChange={({ target }) =>
                setEditor({ ...editor, value: target.value })
              }
            />
          </DialogContent>
          <DialogActions sx={{ justifyContent: "space-between" }}>
            <Button
              disabled={update.isPending}
              onClick={() => update.mutate(null)}
            >
              {t("tasks.reminderDisable")}
            </Button>
            <Button
              disabled={update.isPending || !selected}
              onClick={() => {
                if (selected) {
                  update.mutate(selected.toISOString());
                }
              }}
            >
              {t("common.save")}
            </Button>
          </DialogActions>
        </Popover>
      )}
    </ListItem>
  );
}
