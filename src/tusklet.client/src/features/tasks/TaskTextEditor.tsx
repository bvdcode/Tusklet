import {
  Box,
  ButtonBase,
  InputBase,
  Link,
  Stack,
  Typography,
} from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import SaveStatusIndicator from "../../shared/SaveStatusIndicator";
import { taskNoteParts } from "./taskNoteLinks";

export default function TaskTextEditor({
  field,
  value,
  onSave,
}: {
  field: "title" | "note";
  value: string;
  onSave: (value: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const isTitle = field === "title";
  const inputId = useId();
  const noteLabelId = `${inputId}-label`;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const noteLabelRef = useRef<HTMLButtonElement>(null);
  const cancelling = useRef(false);
  const [draft, setDraft] = useState<string | null>(null);
  const parts = useMemo(
    () => (isTitle ? [] : taskNoteParts(value)),
    [isTitle, value],
  );
  const linkedNote = parts.some(({ href }) => href !== undefined);
  const showLinks = linkedNote && draft === null;
  const save = useMutation({
    meta: { errorTitle: "tasks.updateError" },
    mutationFn: onSave,
    onSuccess: () => setDraft(null),
  });

  function saveOnBlur() {
    if (cancelling.current || save.isPending || draft === null) {
      return;
    }
    const next = draft.trim();
    if (draft === value || next === value || (isTitle && next.length === 0)) {
      setDraft(null);
      return;
    }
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
        setDraft(null);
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
      id={inputId}
      inputRef={inputRef}
      fullWidth
      multiline
      autoFocus={linkedNote}
      value={draft ?? value}
      placeholder={isTitle ? undefined : t("tasks.notePlaceholder")}
      readOnly={save.isPending}
      slotProps={{
        input: {
          "aria-label": isTitle ? t("tasks.taskTitle") : undefined,
          "aria-labelledby": linkedNote ? noteLabelId : undefined,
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
    <Stack spacing={0.5} sx={{ px: 2, mt: 2 }}>
      <Box sx={{ position: "relative" }}>
        {linkedNote ? (
          <ButtonBase
            id={noteLabelId}
            ref={noteLabelRef}
            onClick={editLinkedNote}
            sx={{ typography: "subtitle2" }}
          >
            {t("tasks.note")}
          </ButtonBase>
        ) : (
          <Typography component="label" htmlFor={inputId} variant="subtitle2">
            {t("tasks.note")}
          </Typography>
        )}
        {indicator}
      </Box>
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
    </Stack>
  );
}
