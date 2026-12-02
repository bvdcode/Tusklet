import { Box, InputBase } from "@mui/material";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { maxTaskListNameLength } from "./tasksApi";

export default function TaskListNameEditor({
  name,
  count,
  saving,
  onSave,
  onCancel,
  onReturnFocus,
}: {
  name: string;
  count: string;
  saving: boolean;
  onSave: (name: string) => void;
  onCancel: () => void;
  onReturnFocus: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(name);

  function commit() {
    if (saving) {
      return;
    }
    const next = draft.trim();
    if (next && next !== name) {
      onSave(next);
    } else {
      onCancel();
    }
  }

  return (
    <Box component="span" sx={{ display: "flex", minWidth: 0 }}>
      <Box
        component="span"
        sx={{ position: "relative", minWidth: "1ch", overflow: "hidden" }}
      >
        <Box component="span" aria-hidden="true" sx={{ visibility: "hidden" }}>
          {draft || name}
        </Box>
        <InputBase
          autoFocus
          fullWidth
          readOnly={saving}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (
              event.nativeEvent.isComposing ||
              (event.key !== "Escape" && event.key !== "Enter")
            ) {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            if (!saving) {
              onReturnFocus();
              if (event.key === "Escape") {
                onCancel();
              } else {
                commit();
              }
            }
          }}
          slotProps={{
            input: {
              "aria-label": t("taskLists.name"),
              "aria-busy": saving,
              maxLength: maxTaskListNameLength,
            },
          }}
          sx={{
            position: "absolute",
            inset: 0,
            font: "inherit",
            "& .MuiInputBase-input": {
              p: 0,
              height: "auto",
              lineHeight: "inherit",
              userSelect: "text",
            },
          }}
        />
      </Box>
      {count && (
        <Box component="span" sx={{ whiteSpace: "pre" }}>
          {count}
        </Box>
      )}
    </Box>
  );
}
