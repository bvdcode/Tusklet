import { Box, IconButton, InputBase, Link, Typography } from "@mui/material";
import EditOutlined from "@mui/icons-material/EditOutlined";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import SaveStatusIndicator from "../../shared/SaveStatusIndicator";
import { withoutDraft, type TaskDrafts } from "./taskCache";
import { taskDraftsKey } from "./tasksApi";
import { taskNoteParts } from "./taskNoteLinks";

export default function TaskTextEditor({
  draftId,
  field,
  value,
  onSave,
}: {
  draftId: string;
  field: "title" | "note";
  value: string;
  onSave: (value: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const isTitle = field === "title";
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const noteLabelRef = useRef<HTMLButtonElement>(null);
  const cancelling = useRef(false);
  const client = useQueryClient();
  const queryKey = [...taskDraftsKey, field];
  const { data: unsaved } = useQuery({
    queryKey,
    queryFn: skipToken,
    select: (drafts: TaskDrafts) => drafts[draftId],
    gcTime: Infinity,
  });
  const [inputValue, setDraft] = useState<string | null>(null);
  const draft = inputValue ?? unsaved ?? null;
  function discard() {
    setDraft(null);
    client.setQueryData(queryKey, withoutDraft(draftId));
  }
  const parts = useMemo(
    () => (isTitle ? [] : taskNoteParts(value)),
    [isTitle, value],
  );
  const linkedNote = parts.some(({ href }) => href !== undefined);
  const showLinks = linkedNote && draft === null;
  const save = useMutation({
    meta: { errorTitle: "tasks.updateError" },
    scope: { id: `${draftId}:${field}` },
    mutationFn: onSave,
    onSuccess: (_, submitted) => {
      if (client.getQueryData<TaskDrafts>(queryKey)?.[draftId] === submitted) {
        discard();
      }
    },
  });

  function saveOnBlur() {
    if (cancelling.current || save.isPending || draft === null) {
      return;
    }
    const next = draft.trim();
    if (draft === value || next === value || (isTitle && next.length === 0)) {
      discard();
      return;
    }
    client.setQueryData<TaskDrafts>(queryKey, (drafts) => ({
      ...drafts,
      [draftId]: next,
    }));
    save.mutate(next);
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (!save.isPending) {
        discard();
        cancelling.current = true;
        blurEditor();
        cancelling.current = false;
      }
    } else if (
      event.key === "Enter" &&
      (isTitle || event.ctrlKey || event.metaKey)
    ) {
      event.preventDefault();
      blurEditor();
    }
  }

  function blurEditor() {
    if (noteLabelRef.current) {
      noteLabelRef.current.focus();
    } else {
      inputRef.current?.blur();
    }
  }

  function editLinkedNote() {
    if (inputRef.current) {
      inputRef.current.focus();
    } else {
      setDraft(value);
    }
  }

  const indicator = (
    <SaveStatusIndicator savedAt={save.isSuccess ? save.submittedAt : 0} />
  );
  const input = (
    <InputBase
      inputRef={inputRef}
      fullWidth
      multiline
      autoFocus={linkedNote}
      value={draft ?? value}
      placeholder={isTitle ? undefined : t("tasks.notePlaceholder")}
      readOnly={save.isPending}
      slotProps={{
        input: {
          "aria-label": isTitle ? t("tasks.taskTitle") : t("tasks.note"),
          "aria-busy": save.isPending,
          maxLength: isTitle ? 255 : undefined,
        },
      }}
      onChange={(event) => {
        if (save.isSuccess) {
          save.reset();
        }
        const next = event.target.value;
        setDraft(isTitle ? next.replace(/[\r\n]+/g, " ") : next);
      }}
      onBlur={saveOnBlur}
      onKeyDown={handleKeyDown}
      sx={{
        p: 0,
        minWidth: 0,
        typography: isTitle ? "h6" : "body2",
        "& .MuiInputBase-input": { overflowWrap: "anywhere" },
        "& .MuiInputBase-input::placeholder": {
          color: "text.secondary",
          opacity: 1,
        },
      }}
    />
  );

  if (isTitle) {
    return (
      <Box sx={{ position: "relative" }}>
        {input}
        {indicator}
      </Box>
    );
  }

  return (
    <Box sx={{ mx: 2, mt: 2, position: "relative" }}>
      {indicator}
      {linkedNote && (
        <IconButton
          ref={noteLabelRef}
          tabIndex={showLinks ? 0 : -1}
          aria-label={t("tasks.note")}
          onClick={editLinkedNote}
          size="small"
          sx={{
            position: "absolute",
            width: "1px",
            height: "1px",
            clipPath: "inset(50%)",
            "&:focus-visible": {
              width: "auto",
              height: "auto",
              clipPath: "none",
              insetInlineEnd: 0,
              top: 0,
            },
          }}
        >
          <EditOutlined fontSize="small" />
        </IconButton>
      )}
      {showLinks ? (
        <Typography
          variant="body2"
          component="div"
          sx={{
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
            cursor: "text",
          }}
          onClick={(event) => {
            if (
              !(event.target instanceof Element && event.target.closest("a")) &&
              document.getSelection()?.isCollapsed !== false
            ) {
              editLinkedNote();
            }
          }}
        >
          {parts.map(({ text, href, index }) =>
            href ? (
              <Link
                key={index}
                href={href}
                target="_blank"
                rel="noreferrer"
                dir="ltr"
                sx={{ cursor: "pointer" }}
              >
                {text}
              </Link>
            ) : (
              text
            ),
          )}
        </Typography>
      ) : (
        input
      )}
    </Box>
  );
}
