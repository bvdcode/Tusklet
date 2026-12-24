import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  TextField,
} from "@mui/material";
import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useUserPreferences } from "../accounts/userPreferences";
import DueDateShortcutButtons from "./DueDateShortcutButtons";
import { resolveDueDateChoice } from "./taskDueDate";
import { isPersonalTaskList } from "./taskLists";
import type { CreateTaskInput, TaskList } from "./tasksApi";
import useTaskDueDatePreferences from "./useTaskDueDatePreferences";

type Props = {
  listId: string | null;
  lists: TaskList[];
  saving: boolean;
  onSave: (input: CreateTaskInput, autoListDueDateChoice?: string) => void;
  onClose: () => void;
};

export default function CreateTaskDialog({
  listId,
  lists,
  saving,
  onSave,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const {
    preferences: { defaultTaskListId, timeZone },
  } = useUserPreferences();
  const { dueDateChoiceFor, rememberDueDateChoice } =
    useTaskDueDatePreferences();
  const personal = lists.filter(isPersonalTaskList);
  const preferred =
    personal.find((list) => list.id === defaultTaskListId) ?? personal[0];
  const titleId = useId();
  const [selectedListId, setSelectedListId] = useState(
    listId ?? preferred?.id ?? "",
  );
  const [choices, setChoices] = useState<Partial<Record<string, string>>>({});
  const choice = choices[selectedListId];
  const dueDate = resolveDueDateChoice(
    choice ?? dueDateChoiceFor(selectedListId),
    timeZone,
  );

  function selectDueDate(value: string) {
    setChoices((current) => ({ ...current, [selectedListId]: value }));
    if (selectedListId) {
      rememberDueDateChoice(selectedListId, value);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    if (!title || saving) {
      return;
    }
    onSave(
      {
        listId: selectedListId || null,
        title,
        note: String(form.get("note") ?? "").trim() || null,
        dueDate: dueDate.value,
        isImportant: form.has("important"),
      },
      selectedListId ? undefined : choice,
    );
  }

  return (
    <Dialog
      open
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby={titleId}
    >
      <Stack component="form" onSubmit={submit} aria-busy={saving}>
        <DialogTitle id={titleId}>{t("tasks.create")}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              name="title"
              label={t("tasks.taskTitle")}
              required
              autoFocus
              disabled={saving}
              slotProps={{ htmlInput: { maxLength: 255, pattern: ".*\\S.*" } }}
            />
            {lists.length > 0 && (
              <TextField
                select
                name="listId"
                label={t("tasks.list")}
                value={selectedListId}
                onChange={(event) => setSelectedListId(event.target.value)}
                disabled={saving}
                slotProps={{
                  select: {
                    native: true,
                    sx: { "& select": { textOverflow: "ellipsis" } },
                  },
                  inputLabel: { shrink: true },
                }}
              >
                {!preferred && <option value="">{t("profile.auto")}</option>}
                {lists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.name}
                  </option>
                ))}
              </TextField>
            )}
            <TextField
              name="note"
              label={t("tasks.note")}
              multiline
              minRows={2}
              maxRows={6}
              disabled={saving}
            />
            <Stack spacing={1}>
              <TextField
                name="dueDate"
                label={t("tasks.dueDate")}
                type="date"
                value={dueDate.value ?? ""}
                onChange={(event) =>
                  selectDueDate(event.target.value || "none")
                }
                disabled={saving}
                slotProps={{ inputLabel: { shrink: true } }}
              />
              <DueDateShortcutButtons
                selected={dueDate.shortcut}
                disabled={saving}
                onSelect={selectDueDate}
              />
            </Stack>
            <FormControlLabel
              control={<Checkbox name="important" />}
              label={t("tasks.important")}
              disabled={saving}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" variant="contained" loading={saving}>
            {t("common.create")}
          </Button>
        </DialogActions>
      </Stack>
    </Dialog>
  );
}
