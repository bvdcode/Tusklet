import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import RadioButtonUnchecked from "@mui/icons-material/RadioButtonUnchecked";
import StarRounded from "@mui/icons-material/StarRounded";
import {
  Checkbox,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Typography,
  listItemButtonClasses,
} from "@mui/material";
import type { TFunction } from "i18next";
import { memo } from "react";
import { startTaskDrag } from "./taskDrag";
import { taskChecklistProgress } from "./taskChecklistProgress";
import { dueDateColor } from "./taskDueDate";
import type { TaskRow } from "./taskView";
import { taskWorkspaceHeading } from "./taskWorkspaceStyles";
import type { ChangeTaskCompletion } from "./useTaskCompletion";

export default memo(function TaskListRow({
  task,
  divider,
  selected,
  draggable,
  changing,
  showListName,
  titleId,
  date,
  today,
  t,
  onTaskSelect,
  onCompletionChange,
}: {
  task: TaskRow;
  divider: boolean;
  selected: boolean;
  draggable: boolean;
  changing: boolean;
  showListName: boolean;
  titleId: string;
  date: Intl.DateTimeFormat;
  today: number;
  t: TFunction;
  onTaskSelect: (id: string) => void;
  onCompletionChange: ChangeTaskCompletion;
}) {
  const progress = taskChecklistProgress(task.steps, t);
  const progressId = `${titleId}-steps-${task.id}`;
  const summary = [progress, showListName && task.listName, task.note]
    .filter(Boolean)
    .join(" · ");

  return (
    <ListItem
      component="div"
      disablePadding
      divider={divider}
      sx={{
        bgcolor: selected ? "action.selected" : undefined,
        overflow: "hidden",
        "@media (hover: hover)": {
          "&:hover": { bgcolor: selected ? undefined : "action.hover" },
        },
        "@media (pointer: coarse)": {
          userSelect: "none",
          WebkitTouchCallout: "none",
        },
        [`&:has(> .${listItemButtonClasses.focusVisible})`]: {
          bgcolor: selected ? undefined : "action.focus",
        },
      }}
    >
      <ListItemIcon
        sx={(theme) => ({
          minWidth: { xs: theme.spacing(7), sm: theme.spacing(8) },
          flexShrink: 0,
          justifyContent: "center",
        })}
      >
        <Checkbox
          color="success"
          sx={{ p: 1.5 }}
          checked={task.isCompleted}
          disabled={changing}
          icon={<RadioButtonUnchecked fontSize="small" />}
          checkedIcon={<CheckCircleOutlined fontSize="small" />}
          onChange={(_, checked) => onCompletionChange(task, checked)}
          slotProps={{
            input: {
              "aria-label": t(
                task.isCompleted ? "tasks.reopen" : "tasks.complete",
                { title: task.title },
              ),
            },
          }}
        />
      </ListItemIcon>
      <ListItemButton
        data-task-id={task.id}
        draggable={draggable}
        onDragStart={(event) => {
          if (draggable) {
            startTaskDrag(event, task.id, task.listId);
          }
        }}
        aria-label={task.title}
        aria-describedby={
          [
            task.isImportant && `${titleId}-important-${task.id}`,
            progress && progressId,
          ]
            .filter(Boolean)
            .join(" ") || undefined
        }
        aria-expanded={selected}
        onClick={() => onTaskSelect(task.id)}
        sx={{
          minWidth: 0,
          minHeight: 64,
          display: { xs: "grid", sm: "flex" },
          gridTemplateColumns: "minmax(0, 1fr)",
          alignContent: "center",
          gap: { xs: 0, sm: 1 },
          pl: 0,
          pr: { xs: 1.5, sm: 2.5 },
          [`&:hover, &.${listItemButtonClasses.focusVisible}`]: {
            bgcolor: "transparent",
          },
        }}
      >
        <ListItemText
          primary={
            <Stack
              component="span"
              direction="row"
              sx={{ alignItems: "center" }}
            >
              <Typography component="span" variant="inherit" noWrap>
                {task.title}
              </Typography>
              {task.isImportant && (
                <StarRounded
                  id={`${titleId}-important-${task.id}`}
                  titleAccess={t("tasks.important")}
                  color="action"
                  fontSize="inherit"
                  sx={{ ml: 0.5, flexShrink: 0 }}
                />
              )}
            </Stack>
          }
          secondary={summary || undefined}
          sx={{ minWidth: 0, my: 0 }}
          slotProps={{
            primary: {
              sx: {
                textDecoration: task.isCompleted ? "line-through" : undefined,
              },
            },
            secondary: {
              noWrap: true,
              sx: { display: { xs: "none", sm: "block" } },
            },
          }}
        />
        {(task.dueDate || progress) && (
          <Stack
            direction="row"
            sx={{
              display: task.dueDate ? "flex" : { xs: "flex", sm: "none" },
              maxWidth: { xs: "100%", sm: "60%" },
              minWidth: 0,
              flexShrink: 0,
              alignItems: "baseline",
              gap: 1,
            }}
          >
            {task.dueDate && (
              <Typography
                component="time"
                dateTime={task.dueDate}
                variant="body2"
                color={dueDateColor(
                  task.dueDate,
                  today,
                  task.isCompleted || task.archivedAt != null,
                )}
                noWrap
                sx={{ flexShrink: { xs: 0, sm: 1 } }}
              >
                {date.format(new Date(task.dueDate))}
              </Typography>
            )}
            {progress && (
              <Typography
                variant="body2"
                color="text.secondary"
                noWrap
                sx={{ display: { sm: "none" } }}
              >
                {progress}
              </Typography>
            )}
          </Stack>
        )}
        {progress && (
          <Typography
            component="span"
            id={progressId}
            sx={taskWorkspaceHeading}
          >
            {progress}
          </Typography>
        )}
      </ListItemButton>
    </ListItem>
  );
});
