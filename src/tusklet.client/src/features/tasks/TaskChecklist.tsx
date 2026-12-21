import AddRounded from "@mui/icons-material/AddRounded";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import CloseRounded from "@mui/icons-material/CloseRounded";
import RadioButtonUnchecked from "@mui/icons-material/RadioButtonUnchecked";
import {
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
  useMediaQuery,
} from "@mui/material";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { taskChecklistProgress } from "./taskChecklistProgress";
import type { TaskStep } from "./tasksApi";
import { taskStepTitle, taskStepToggle } from "./taskWorkspaceStyles";
import useTaskChecklist from "./useTaskChecklist";
import useStepDrafts from "./useStepDrafts";

const stepControl = { p: 1, marginInlineEnd: 0.75 };

export default function TaskChecklist({
  taskId,
  steps,
  isRecurring,
  ownerId,
  requestToken,
}: {
  taskId: string;
  steps: TaskStep[];
  isRecurring: boolean;
  ownerId: string;
  requestToken: string;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const sectionLabel = t("tasks.checklist.title");
  const addLabel = t("tasks.checklist.add");
  const [input, setTitle] = useState<string | null>(null);
  const [enteringFirstStep, setEnteringFirstStep] = useState(false);
  const addButton = useRef<HTMLDivElement>(null);
  const addInput = useRef<HTMLInputElement>(null);
  const checklist = useTaskChecklist(
    taskId,
    ownerId,
    requestToken,
    isRecurring,
  );
  const { adding, addedStepId, stepPending } = checklist;
  const {
    addDraft,
    discardNewStep,
    rememberNewStep,
    discardStep,
    stepInput,
    cancellingRef,
  } = useStepDrafts(`${ownerId}:${taskId}`, checklist);
  const title = input ?? addDraft ?? "";
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const hasSteps = steps.length > 0;
  const showAddForm = hasSteps || enteringFirstStep || !!addDraft;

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
        <ListItem component="div" dense sx={{ py: 0.5 }}>
          <ListItemText
            primary={sectionLabel}
            secondary={taskChecklistProgress(steps, t)}
            slotProps={{
              primary: { id: titleId, component: "h3" },
              secondary: { role: "status" },
            }}
          />
        </ListItem>
      ) : (
        <ListItemButton
          dense
          ref={addButton}
          aria-label={showAddForm ? t("common.close") : addLabel}
          aria-expanded={showAddForm}
          onClick={() => {
            if (showAddForm && title.trim()) {
              addInput.current?.form?.requestSubmit();
            } else {
              discardNewStep();
              setEnteringFirstStep(!showAddForm);
            }
          }}
          onMouseDown={(event) => event.preventDefault()}
          sx={taskStepToggle}
        >
          <ListItemText
            primary={sectionLabel}
            secondary={<AddRounded fontSize="small" color="action" />}
            slotProps={{ primary: { id: titleId, component: "h3" } }}
          />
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
                        checklist.mutate(
                          { type: "remove", stepId: step.id },
                          () => discardStep(step.id),
                        )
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
                    {...stepInput(step)}
                    readOnly={renaming || removing}
                    slotProps={{
                      input: {
                        "aria-label": t("tasks.checklist.rename", {
                          title: step.title,
                        }),
                        maxLength: 255,
                      },
                    }}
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
        onEntering={
          enteringFirstStep ? () => addInput.current?.focus() : undefined
        }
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
              !adding
            ) {
              event.preventDefault();
              event.stopPropagation();
              setTitle(null);
              discardNewStep();
              setEnteringFirstStep(false);
              cancellingRef.current = true;
              addInput.current?.blur();
              addButton.current?.focus();
              cancellingRef.current = false;
            }
          }}
          onSubmit={(event) => {
            event.preventDefault();
            const next = title.trim();
            if (cancellingRef.current || adding) {
              return;
            }
            setTitle(null);
            if (next) {
              const clear = rememberNewStep(next);
              checklist.mutate({ type: "add", title: next }, () => {
                setEnteringFirstStep(false);
                clear();
              });
            } else {
              discardNewStep();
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
    </Stack>
  );
}
