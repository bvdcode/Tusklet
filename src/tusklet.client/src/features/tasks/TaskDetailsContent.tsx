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
import { dueDateColor, getLocalToday } from "./taskDueDate";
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
  const edge = useTheme().direction === "rtl" ? "left" : "right";
  const menuId = useId();
  const listButtonId = useId();
  const dueDatePickerId = useId();
  const [dueDateAnchor, setDueDateAnchor] = useState<HTMLElement | null>(null);
  const [listAnchor, setListAnchor] = useState<HTMLElement | null>(null);
  const list = lists.find((item) => item.id === task.listId);
  const member = list?.isMember === true;
  const destinations = lists.filter((list) => !list.isMember && !list.isInbox);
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
    mutationFn: (value: string | null) => onUpdate(task.id, { dueDate: value }),
    onSuccess: () => setDueDateAnchor(null),
  });
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  function editDueDate(anchor: HTMLElement | null) {
    setDueDateAnchor(anchor);
  }

  return (
    <>
      <TaskDetailsHeader
        title={task.title}
        titleId={titleId}
        compact={compact}
        onClose={onClose}
        onSave={(title) => onUpdate(task.id, { title })}
      />
      <Box
        sx={{
          px: 1,
          pb: 2,
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          scrollbarWidth: "thin",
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
            showCompletionAuthor={list?.isShared === true}
            pending={completionPending}
            onChange={onCompletionChange}
          />
          {member ? (
            <ListItem>
              <ListItemText
                primary={t("tasks.list")}
                secondary={task.listName}
              />
            </ListItem>
          ) : (
            destinations.length > 0 && (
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
                        sx={{ alignItems: "center", gap: 0.5 }}
                      >
                        <span>{task.listName || t("tasks.noList")}</span>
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
            )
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
                          getLocalToday(),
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
          <TaskReminder task={task} onUpdate={onUpdate} />
          <TaskMetadata task={task} />
        </List>
        <TaskTextEditor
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
        <MenuItem
          selected={task.listId === ownerId}
          onClick={() => {
            setListAnchor(null);
            if (task.listId !== ownerId) {
              move.mutate(ownerId);
            }
          }}
        >
          {t("tasks.noList")}
        </MenuItem>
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
            {list.name}
          </MenuItem>
        ))}
      </Menu>
      {dueDateAnchor && (
        <TaskDueDatePicker
          id={dueDatePickerId}
          anchor={dueDateAnchor}
          value={task.dueDate}
          saving={dueDate.isPending}
          onSave={dueDate.mutate}
          onClose={() => editDueDate(null)}
        />
      )}
    </>
  );
}
