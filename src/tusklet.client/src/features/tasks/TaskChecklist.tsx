import AddRounded from "@mui/icons-material/AddRounded";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import CloseRounded from "@mui/icons-material/CloseRounded";
import RadioButtonUnchecked from "@mui/icons-material/RadioButtonUnchecked";
import {
  Alert,
  Checkbox,
  CircularProgress,
  Collapse,
  IconButton,
  InputBase,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { taskChecklistProgress } from "./taskChecklistProgress";
import type { TaskStep } from "./tasksApi";
import {
  taskChecklistHeader,
  taskStepTitle,
  taskStepToggle,
} from "./taskWorkspaceStyles";
import useTaskChecklist from "./useTaskChecklist";

const stepControl = { p: 1, marginInlineEnd: 0.75 };
type StepDraft = { id: string; title: string };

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
  const sectionLabel = t("tasks.checklist.title");
  const addLabel = t("tasks.checklist.add");
  const [title, setTitle] = useState("");
  const [enteringFirstStep, setEnteringFirstStep] = useState(false);
  const [draft, setDraft] = useState<StepDraft | null>(null);
  const cancelling = useRef(false);
  const addButton = useRef<HTMLDivElement>(null);
  const addInput = useRef<HTMLInputElement>(null);
  const checklist = useTaskChecklist(taskId, ownerId, requestToken);
  const { adding, addedStepId, dismissError, hasError, stepPending } =
    checklist;
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const hasSteps = steps.length > 0;
  const showAddForm = hasSteps || enteringFirstStep;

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
    const { key, nativeEvent, target } = event;
    if (nativeEvent.isComposing || !(target instanceof HTMLTextAreaElement)) {
      return;
    }
    if (key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setDraft(null);
      cancelling.current = true;
      target.blur();
      cancelling.current = false;
    } else if (key === "Enter") {
      event.preventDefault();
      target.blur();
    }
  }

  return (
    <Stack
      component="section"
      aria-labelledby={titleId}
      sx={{ mb: hasSteps ? 2 : 0 }}
      onBlur={(event) => {
        const scope = hasSteps
          ? event.target.closest("form")
          : event.currentTarget;
        if (showAddForm && scope?.contains(event.relatedTarget) === false) {
          setEnteringFirstStep(false);
          addInput.current?.form?.requestSubmit();
        }
      }}
    >
      {hasSteps ? (
        <Stack direction="row" sx={taskChecklistHeader}>
          <Typography component="h3" variant="subtitle2" id={titleId}>
            {sectionLabel}
          </Typography>
          <Typography variant="body2" color="text.secondary" role="status">
            {taskChecklistProgress(steps, t)}
          </Typography>
        </Stack>
      ) : (
        <ListItemButton
          dense
          ref={addButton}
          aria-label={enteringFirstStep ? t("common.close") : addLabel}
          aria-expanded={enteringFirstStep}
          onClick={() => setEnteringFirstStep(!enteringFirstStep)}
          onMouseDown={(event) => event.preventDefault()}
          sx={taskStepToggle}
        >
          <ListItemText
            primary={sectionLabel}
            slotProps={{ primary: { id: titleId, component: "h3" } }}
          />
          <AddRounded fontSize="small" color="action" />
        </ListItemButton>
      )}
      {hasSteps && (
        <List disablePadding dense aria-labelledby={titleId} sx={{ px: 2 }}>
          {steps.map((step) => {
            const { completion, removing, renaming } = stepPending(step.id);
            const StatusIcon = step.isCompleted
              ? CheckCircleOutlined
              : RadioButtonUnchecked;
            const icon = completion?.showProgress ? (
              <CircularProgress
                size="1.25rem"
                color="inherit"
                aria-label={t("common.loading")}
              />
            ) : (
              <StatusIcon fontSize="small" />
            );
            return (
              <Collapse
                component="li"
                key={step.id}
                in
                appear={!reducedMotion && step.id === addedStepId}
                timeout="auto"
              >
                <ListItem
                  component="div"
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
                    icon={icon}
                    checkedIcon={icon}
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
                    sx={taskStepTitle(step.isCompleted)}
                  />
                </ListItem>
              </Collapse>
            );
          })}
        </List>
      )}
      <Collapse
        in={showAddForm}
        timeout="auto"
        mountOnEnter
        unmountOnExit
        onEntering={hasSteps ? undefined : () => addInput.current?.focus()}
      >
        <Stack
          component="form"
          direction="row"
          inert={!showAddForm}
          sx={{ alignItems: "center", px: 2, pt: 1, pb: hasSteps ? 0 : 1 }}
          onKeyDown={(event) => {
            if (
              event.key === "Escape" &&
              !event.nativeEvent.isComposing &&
              !hasSteps &&
              !adding
            ) {
              event.preventDefault();
              event.stopPropagation();
              setTitle("");
              setEnteringFirstStep(false);
              addButton.current?.focus();
            }
          }}
          onSubmit={(event) => {
            event.preventDefault();
            const next = title.trim();
            if (next && !adding) {
              checklist.mutate({ type: "add", title: next }, () => {
                setEnteringFirstStep(false);
                setTitle((current) => (current === title ? "" : current));
              });
            }
          }}
        >
          <IconButton
            type="submit"
            color="primary"
            size="small"
            aria-label={addLabel}
            disabled={adding || !title.trim()}
            onMouseDown={(event) => event.preventDefault()}
            sx={stepControl}
          >
            <AddRounded fontSize="small" />
          </IconButton>
          <InputBase
            fullWidth
            inputRef={addInput}
            readOnly={adding}
            placeholder={addLabel}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            slotProps={{ input: { "aria-label": addLabel, maxLength: 255 } }}
            sx={{
              typography: "body2",
              "& input::placeholder": { color: "text.secondary", opacity: 1 },
            }}
          />
        </Stack>
      </Collapse>
      {hasError && (
        <Alert severity="error" onClose={dismissError} sx={{ mx: 2, mt: 1 }}>
          {t("tasks.updateError")}
        </Alert>
      )}
    </Stack>
  );
}
