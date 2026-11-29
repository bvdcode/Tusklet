import AddRounded from "@mui/icons-material/AddRounded";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import CloseRounded from "@mui/icons-material/CloseRounded";
import RadioButtonUnchecked from "@mui/icons-material/RadioButtonUnchecked";
import {
  Alert,
  Checkbox,
  CircularProgress,
  IconButton,
  InputBase,
  List,
  ListItem,
  Stack,
  Typography,
} from "@mui/material";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { taskChecklistProgress } from "./taskChecklistProgress";
import type { TaskStep } from "./tasksApi";
import useTaskChecklist from "./useTaskChecklist";

const stepControl = { p: 1 };

export default function TaskChecklist({
  taskId,
  steps,
  ownerId,
  requestToken,
}: {
  taskId: string;
  steps: TaskStep[];
  ownerId: string;
  requestToken: string;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const [title, setTitle] = useState("");
  const [draft, setDraft] = useState<{ id: string; title: string } | null>(
    null,
  );
  const cancelling = useRef(false);
  const checklist = useTaskChecklist(taskId, ownerId, requestToken);
  const adding = checklist.pendingChanges.some(
    ({ change }) => change.type === "add",
  );
  const progress = taskChecklistProgress(steps, t);

  function saveStepTitle(step: TaskStep) {
    if (cancelling.current || draft?.id !== step.id) {
      return;
    }
    const next = draft.title.trim();
    if (!next || next === step.title) {
      setDraft(null);
      return;
    }
    checklist.mutate({ type: "rename", stepId: step.id, title: next }, () =>
      setDraft((current) => (current === draft ? null : current)),
    );
  }

  function handleStepKeyDown(event: KeyboardEvent) {
    if (
      event.nativeEvent.isComposing ||
      !(event.target instanceof HTMLTextAreaElement)
    ) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setDraft(null);
      cancelling.current = true;
      event.target.blur();
      cancelling.current = false;
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.target.blur();
    }
  }

  return (
    <Stack
      component="section"
      aria-labelledby={titleId}
      spacing={1}
      sx={{ px: 2, mb: 2 }}
    >
      <Stack
        direction="row"
        sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 1 }}
      >
        <Typography component="h3" variant="subtitle2" id={titleId}>
          {t("tasks.checklist.title")}
        </Typography>
        {progress && (
          <Typography variant="body2" color="text.secondary" role="status">
            {progress}
          </Typography>
        )}
      </Stack>
      {steps.length > 0 && (
        <List disablePadding dense aria-labelledby={titleId}>
          {steps.map((step) => {
            const changes = checklist.pendingChanges.filter(
              ({ change }) => "stepId" in change && change.stepId === step.id,
            );
            const completion = changes.find(
              ({ change }) => change.type === "complete",
            );
            const removing = changes.some(
              ({ change }) => change.type === "remove",
            );
            const renaming = changes.some(
              ({ change }) => change.type === "rename",
            );
            const progressIcon = completion?.showProgress ? (
              <CircularProgress
                size="1.25rem"
                color="inherit"
                aria-label={t("common.loading")}
              />
            ) : null;
            return (
              <ListItem
                key={step.id}
                disableGutters
                disablePadding
                secondaryAction={
                  <IconButton
                    edge="end"
                    size="small"
                    aria-label={t("tasks.checklist.remove", {
                      title: step.title,
                    })}
                    disabled={removing}
                    onClick={() =>
                      checklist.mutate({ type: "remove", stepId: step.id })
                    }
                  >
                    <CloseRounded fontSize="small" />
                  </IconButton>
                }
              >
                <Checkbox
                  color="success"
                  size="small"
                  checked={step.isCompleted}
                  readOnly={Boolean(completion) || removing}
                  icon={
                    progressIcon ?? <RadioButtonUnchecked fontSize="small" />
                  }
                  checkedIcon={
                    progressIcon ?? <CheckCircleOutlined fontSize="small" />
                  }
                  slotProps={{
                    input: {
                      "aria-label": step.title,
                      "aria-busy": Boolean(completion),
                      "aria-disabled": Boolean(completion) || removing,
                    },
                  }}
                  sx={stepControl}
                  onChange={(_, isCompleted) =>
                    checklist.mutate({
                      type: "complete",
                      stepId: step.id,
                      isCompleted,
                    })
                  }
                />
                <InputBase
                  fullWidth
                  multiline
                  value={draft?.id === step.id ? draft.title : step.title}
                  readOnly={renaming || removing}
                  slotProps={{
                    input: {
                      "aria-label": t("tasks.checklist.rename", {
                        title: step.title,
                      }),
                      maxLength: 255,
                    },
                  }}
                  onChange={(event) =>
                    setDraft({
                      id: step.id,
                      title: event.target.value.replace(/[\r\n]+/g, " "),
                    })
                  }
                  onBlur={() => saveStepTitle(step)}
                  onKeyDown={handleStepKeyDown}
                  sx={{
                    p: 0,
                    minWidth: 0,
                    typography: "body2",
                    "& .MuiInputBase-input": { overflowWrap: "anywhere" },
                    "&:not(.Mui-focused) .MuiInputBase-input": {
                      textDecoration: step.isCompleted
                        ? "line-through"
                        : undefined,
                    },
                  }}
                />
              </ListItem>
            );
          })}
        </List>
      )}
      <Stack
        component="form"
        direction="row"
        sx={{ alignItems: "center" }}
        onSubmit={(event) => {
          event.preventDefault();
          const next = title.trim();
          if (next && !adding) {
            checklist.mutate({ type: "add", title: next }, () =>
              setTitle((current) => (current === title ? "" : current)),
            );
          }
        }}
      >
        <IconButton
          type="submit"
          color="primary"
          size="small"
          aria-label={t("tasks.checklist.add")}
          disabled={adding || !title.trim()}
          sx={stepControl}
        >
          <AddRounded fontSize="small" />
        </IconButton>
        <InputBase
          fullWidth
          placeholder={t("tasks.checklist.add")}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          slotProps={{
            input: { "aria-label": t("tasks.checklist.add"), maxLength: 255 },
          }}
          sx={{
            typography: "body2",
            "& input::placeholder": { color: "text.secondary", opacity: 1 },
          }}
        />
      </Stack>
      {checklist.hasError && (
        <Alert severity="error" onClose={checklist.dismissError}>
          {t("tasks.updateError")}
        </Alert>
      )}
    </Stack>
  );
}
