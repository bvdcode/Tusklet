import CheckRounded from "@mui/icons-material/CheckRounded";
import {
  Box,
  Button,
  IconButton,
  Popover,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { taskListPalette } from "../../shared/theme";
import { taskListColorText } from "./taskListColor";

export default function TaskListColorPicker({
  id,
  anchor,
  selected,
  lastCustomColor,
  saving,
  onSelect,
  onClose,
}: {
  id: string;
  anchor: HTMLElement;
  selected: number | null;
  lastCustomColor: string;
  saving: boolean;
  onSelect: (
    color: number | null,
    customColor: string | undefined,
    onSaved: () => void,
  ) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [custom, setCustom] = useState(() =>
    (lastCustomColor || taskListPalette.blue).toLowerCase(),
  );

  return (
    <Popover
      open
      anchorEl={anchor}
      anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      transformOrigin={{ vertical: "top", horizontal: "center" }}
      onClose={saving ? undefined : onClose}
      slotProps={{
        paper: {
          id,
          role: "dialog",
          "aria-label": t("taskLists.colorTitle"),
          sx: {
            mt: 0.5,
            p: 2,
            width: "22rem",
            maxWidth: (theme) => `calc(100% - ${theme.spacing(4)})`,
          },
        },
      }}
    >
      <Stack
        direction="row"
        sx={{
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          mb: 1,
        }}
      >
        <Typography component="h3" variant="subtitle2">
          {t("taskLists.colorTitle")}
        </Typography>
        <Button
          size="small"
          color="inherit"
          aria-pressed={selected === null}
          disabled={saving}
          onClick={() => onSelect(null, undefined, onClose)}
        >
          {t("taskLists.noColor")}
        </Button>
      </Stack>
      <Stack spacing={2}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            justifyItems: "center",
            gap: 0.5,
          }}
        >
          {Object.entries(taskListPalette).map(([name, hex]) => {
            const value = Number.parseInt(hex.slice(1), 16);
            const label = t(`taskLists.colors.${name}`);
            return (
              <Tooltip key={name} title={label}>
                <IconButton
                  aria-label={label}
                  aria-pressed={selected === value}
                  disabled={saving}
                  onClick={() => onSelect(value, undefined, onClose)}
                  sx={{ width: 44, height: 44, maxWidth: "100%" }}
                >
                  <Box
                    component="span"
                    sx={(theme) => ({
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      border: 1,
                      borderColor: "text.secondary",
                      bgcolor: hex,
                      color: taskListColorText(theme, hex),
                    })}
                  >
                    {selected === value && <CheckRounded fontSize="small" />}
                  </Box>
                </IconButton>
              </Tooltip>
            );
          })}
        </Box>
        <Stack
          component="form"
          direction="row"
          spacing={1}
          sx={{ alignItems: "center" }}
          onSubmit={(event) => {
            event.preventDefault();
            onSelect(Number.parseInt(custom.slice(1), 16), custom, onClose);
          }}
        >
          <TextField
            fullWidth
            type="color"
            size="small"
            label={t("taskLists.customColor")}
            value={custom}
            disabled={saving}
            onChange={(event) => setCustom(event.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <Button
            type="submit"
            disabled={saving}
            variant="contained"
            sx={{ alignSelf: "stretch", flexShrink: 0 }}
          >
            {t("common.save")}
          </Button>
        </Stack>
      </Stack>
    </Popover>
  );
}
