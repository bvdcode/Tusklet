import { Button, Stack, TextField } from "@mui/material";
import { useState } from "react";
import { useTranslation } from "react-i18next";

const maxListNameLength = 40;

export default function TaskListNameForm({
  initialName,
  creating,
  saving,
  onSave,
  onCancel,
}: {
  initialName: string;
  creating: boolean;
  saving: boolean;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initialName);
  const trimmed = name.trim();
  const canSave =
    trimmed.length > 0 &&
    trimmed.length <= maxListNameLength &&
    trimmed !== initialName;

  return (
    <Stack
      component="form"
      direction={{ xs: "column", sm: "row" }}
      spacing={1}
      sx={{
        alignItems: { sm: "center" },
        borderTop: 1,
        borderColor: "divider",
        p: 1.5,
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave && !saving) {
          onSave(trimmed);
        }
      }}
    >
      <TextField
        autoFocus
        required
        fullWidth
        size="small"
        label={t("taskLists.name")}
        value={name}
        onChange={(event) => setName(event.target.value)}
        slotProps={{ htmlInput: { maxLength: maxListNameLength } }}
      />
      <Stack direction="row" spacing={0.5} sx={{ justifyContent: "flex-end" }}>
        <Button color="inherit" disabled={saving} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button
          type="submit"
          loading={saving}
          disabled={!canSave}
        >
          {t(creating ? "common.create" : "common.save")}
        </Button>
      </Stack>
    </Stack>
  );
}
