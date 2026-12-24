import CalendarTodayOutlined from "@mui/icons-material/CalendarTodayOutlined";
import KeyboardArrowDownRounded from "@mui/icons-material/KeyboardArrowDownRounded";
import StarBorderRounded from "@mui/icons-material/StarBorderRounded";
import StarRounded from "@mui/icons-material/StarRounded";
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import TaskListGlyph from "./TaskListGlyph";
import { useTranslation } from "react-i18next";
import TaskChecklist from "./TaskChecklist";
import TaskDetailsHeader from "./TaskDetailsHeader";
import TaskDueDatePicker from "./TaskDueDatePicker";
import TaskMetadata from "./TaskMetadata";
import TaskReminder from "./TaskReminder";
import TaskStatus from "./TaskStatus";
import TaskTextEditor from "./TaskTextEditor";
import { useUserPreferences } from "../accounts/userPreferences";
import { dueDateColor, resolveDueDateChoice } from "./taskDueDate";
import useTaskDueDatePreferences from "./useTaskDueDatePreferences";
import type { TaskList, UpdateTaskInput } from "./tasksApi";
import type { TaskRow } from "./taskView";
import type { ChangeTaskCompletion } from "./useTaskCompletion";

export default function TaskDetailsContent({
  ownerId,
  requestToken,
  task,
  lists,
  titleId,
  onClose,
  onUpdate,
  completionPending,
  onCompletionChange,
  compact,
}: {
  ownerId: string;
  requestToken: string;
  task: TaskRow;
  lists: TaskList[];
  titleId: string;
  onClose: () => void;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
  completionPending: boolean;
  onCompletionChange: ChangeTaskCompletion;
  compact: boolean;
}) {
  const { t, i18n } = useTranslation();
  const {
    today,
    preferences: { timeZone },
  } = useUserPreferences();
  const { rememberDueDateChoice } = useTaskDueDatePreferences();
  const completionId = useId();
  const edge = useTheme().direction === "rtl" ? "left" : "right";
  const draftId = `${ownerId}:${task.id}`;
  const menuId = useId();
  const listButtonId = useId();
  const dueDatePickerId = useId();
  const [dueDateAnchor, setDueDateAnchor] = useState<HTMLElement | null>(null);
  const [listAnchor, setListAnchor] = useState<HTMLElement | null>(null);
  const list = lists.find((item) => item.id === task.listId);
  const destinations = lists.filter((list) => !list.isMember);
  const listName = (
    <Typography component="span" variant="inherit" noWrap title={task.listName}>
      {task.listName}
    </Typography>
  );
  const move = useMutation({
    meta: { errorTitle: "tasks.updateError" },
    mutationFn: (listId: string) => onUpdate(task.id, { listId }),
  });
  const importance = useMutation({
    meta: { errorTitle: "tasks.updateError" },
    mutationFn: (isImportant: boolean) => onUpdate(task.id, { isImportant }),
  });
  const dueDate = useMutation({
    meta: { errorTitle: "tasks.dueDateError" },
    mutationFn: ({ choice }: { choice: string; listId: string }) =>
      onUpdate(task.id, {
        dueDate: resolveDueDateChoice(choice, timeZone).value,
      }),
    onSuccess: (_, { choice, listId }) => {
      rememberDueDateChoice(listId, choice);
      setDueDateAnchor(null);
    },
  });
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  function editDueDate(anchor: HTMLElement | null) {
    setDueDateAnchor(anchor);
  }

  return (
    <Box sx={{ overflowY: "auto", scrollbarWidth: "thin" }}>
      <TaskDetailsHeader
        draftId={draftId}
        task={task}
        completionId={completionId}
        showCompletionAuthor={list?.isShared === true}
        titleId={titleId}
        compact={compact}
        onClose={onClose}
        onSave={(title) => onUpdate(task.id, { title })}
      />
      <Box
        sx={{
          px: 1,
          pb: 2,

          "& .MuiListItemText-root": {
            my: 0.75,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 1,
            overflowWrap: "anywhere",
          },
          "& .MuiListItemText-primary": { maxWidth: "45%", flexShrink: 0 },
          "& .MuiListItemText-secondary": {
            display: "flex",
            alignItems: "center",
            minWidth: 0,
            textAlign: "end",
          },
        }}
      >
        <TaskChecklist
          taskId={task.id}
          steps={task.steps}
          isRecurring={task.recurrence !== null}
          ownerId={ownerId}
          requestToken={requestToken}
        />
        <List disablePadding dense>
          <TaskStatus
            task={task}
            completionId={completionId}
            pending={completionPending}
            onChange={onCompletionChange}
          />
          {!task.canMove ? (
            <ListItem>
              <ListItemText primary={t("tasks.list")} secondary={listName} />
            </ListItem>
          ) : (
            <ListItem disablePadding>
              <ListItemButton
                id={listButtonId}
                disabled={move.isPending}
                aria-haspopup="menu"
                aria-expanded={listAnchor !== null}
                aria-controls={listAnchor ? menuId : undefined}
                onClick={(event) => setListAnchor(event.currentTarget)}
              >
                <ListItemText
                  primary={t("tasks.list")}
                  secondary={
                    <Stack
                      component="span"
                      direction="row"
                      sx={{ alignItems: "center", gap: 0.5, minWidth: 0 }}
                    >
                      {listName}
                      <KeyboardArrowDownRounded
                        fontSize="small"
                        color="action"
                        sx={{ flexShrink: 0 }}
                      />
                    </Stack>
                  }
                />
              </ListItemButton>
            </ListItem>
          )}
          <ListItem disablePadding>
            <ListItemButton
              disabled={dueDate.isPending}
              aria-haspopup="dialog"
              aria-expanded={dueDateAnchor !== null}
              aria-controls={dueDateAnchor ? dueDatePickerId : undefined}
              onClick={(event) => editDueDate(event.currentTarget)}
            >
              <ListItemText
                primary={t("tasks.dueDate")}
                secondary={
                  <Stack
                    component="span"
                    direction="row"
                    sx={{ alignItems: "center", gap: 0.75 }}
                  >
                    {task.dueDate && (
                      <Typography
                        component="time"
                        dateTime={task.dueDate}
                        variant="body2"
                        color={dueDateColor(
                          task.dueDate,
                          Date.parse(today),
                          task.isCompleted || task.archivedAt != null,
                        )}
                      >
                        {date.format(new Date(task.dueDate))}
                      </Typography>
                    )}
                    <CalendarTodayOutlined
                      fontSize="small"
                      color="action"
                      sx={{ flexShrink: 0 }}
                    />
                  </Stack>
                }
              />
            </ListItemButton>
          </ListItem>
          <ListItem disablePadding>
            <ListItemButton
              disabled={importance.isPending}
              aria-pressed={task.isImportant}
              onClick={() => importance.mutate(!task.isImportant)}
            >
              <ListItemText
                primary={t("tasks.important")}
                secondary={
                  task.isImportant ? (
                    <StarRounded color="primary" fontSize="small" />
                  ) : (
                    <StarBorderRounded color="action" fontSize="small" />
                  )
                }
              />
            </ListItemButton>
          </ListItem>
          {!task.isCompleted && !task.archivedAt && (
            <TaskReminder task={task} onUpdate={onUpdate} />
          )}
          <TaskMetadata task={task} />
        </List>
        <TaskTextEditor
          draftId={draftId}
          field="note"
          value={task.note ?? ""}
          onSave={(note) => onUpdate(task.id, { note: note || null })}
        />
      </Box>
      <Menu
        anchorEl={listAnchor}
        open={listAnchor !== null}
        onClose={() => setListAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: edge }}
        transformOrigin={{ vertical: "top", horizontal: edge }}
        slotProps={{ list: { id: menuId, "aria-labelledby": listButtonId } }}
      >
        {destinations.map((list) => (
          <MenuItem
            key={list.id}
            selected={list.id === task.listId}
            onClick={() => {
              setListAnchor(null);
              if (list.id !== task.listId) {
                move.mutate(list.id);
              }
            }}
          >
            <TaskListGlyph icon={list.icon} color={list.color} />
            <Typography
              component="span"
              variant="inherit"
              noWrap
              title={list.name}
            >
              {list.name}
            </Typography>
          </MenuItem>
        ))}
      </Menu>
      {dueDateAnchor && (
        <TaskDueDatePicker
          id={dueDatePickerId}
          anchor={dueDateAnchor}
          value={task.dueDate}
          saving={dueDate.isPending}
          onSave={(choice) => dueDate.mutate({ choice, listId: task.listId })}
          onClose={() => editDueDate(null)}
        />
      )}
    </Box>
  );
}
