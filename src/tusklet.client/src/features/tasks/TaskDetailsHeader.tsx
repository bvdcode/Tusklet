import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useUserPreferences } from "../accounts/userPreferences";
import type { TaskRow } from "./taskView";
import TaskTextEditor from "./TaskTextEditor";
import { taskWorkspaceHeading } from "./taskWorkspaceStyles";

export default function TaskDetailsHeader({
  draftId,
  task,
  completionId,
  showCompletionAuthor,
  titleId,
  compact,
  onClose,
  onSave,
}: {
  draftId: string;
  task: TaskRow;
  completionId: string;
  showCompletionAuthor: boolean;
  titleId: string;
  compact: boolean;
  onClose: () => void;
  onSave: (title: string) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const { preferences } = useUserPreferences();
  const completedAt = task.isCompleted ? task.completedAt : null;
  const completedBy =
    showCompletionAuthor && completedAt ? task.completedBy : null;
  const completionTime = completedAt
    ? new Intl.DateTimeFormat(i18n.resolvedLanguage, {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZone: preferences.timeZone,
      }).format(new Date(completedAt))
    : null;
  const { title } = task;

  return (
    <Stack
      direction="row"
      sx={{
        position: "relative",
        alignItems: "flex-start",
        px: 3,
        py: { xs: 1, sm: 2 },
        gap: 1,
        flexShrink: 0,
      }}
    >
      {compact && (
        <IconButton
          onClick={onClose}
          aria-label={t("common.back")}
          sx={(theme) => ({
            flexShrink: 0,
            [theme.breakpoints.down("sm")]: {
              position: "absolute",
              insetInlineStart: theme.spacing(1),
              insetBlockStart: 0,
              zIndex: 1,
              width: theme.spacing(5),
              height: theme.spacing(5),
              pt: 1.5,
              pb: 0.5,
              "& svg": { fontSize: theme.typography.pxToRem(20) },
            },
          })}
        >
          <ArrowBackRounded
            sx={{
              transform: (theme) =>
                theme.direction === "rtl" ? "scaleX(-1)" : undefined,
            }}
          />
        </IconButton>
      )}
      <Box
        sx={(theme) => ({
          minWidth: 0,
          flex: 1,
          alignSelf: "center",
          ...(compact && {
            [theme.breakpoints.down("sm")]: {
              "& textarea": { textIndent: theme.spacing(3.5) },
            },
          }),
        })}
      >
        <Typography id={titleId} component="h2" sx={taskWorkspaceHeading}>
          {title}
        </Typography>
        <TaskTextEditor
          draftId={draftId}
          field="title"
          value={title}
          onSave={onSave}
        />
        {completedAt && (
          <Stack
            id={completionId}
            direction="row"
            sx={{
              mt: 0.5,
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: 0.5,
              typography: "caption",
              color: "text.secondary",
              overflowWrap: "anywhere",
            }}
          >
            <time dateTime={completedAt}>
              {t("tasks.progress.Completed")} · {completionTime}
            </time>
            {completedBy && (
              <span>
                {t("notification.taskCompletedBy", { name: completedBy })}
              </span>
            )}
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
