import CheckRounded from "@mui/icons-material/CheckRounded";
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { taskListPalette } from "../../shared/theme";
import { taskListColorText } from "./taskListColor";

export default function TaskListColorDialog({
  selected,
  lastCustomColor,
  saving,
  onSelect,
  onClose,
}: {
  selected: number | null;
  lastCustomColor: string;
  saving: boolean;
  onSelect: (color: number | null, customColor?: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const [custom, setCustom] = useState(() =>
    (lastCustomColor || taskListPalette.blue).toLowerCase(),
  );

  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      slotProps={{
        paper: {
          sx: (theme) => ({
            [theme.breakpoints.down("sm")]: {
              mx: 2,
              width: `calc(100% - ${theme.spacing(4)})`,
            },
          }),
        },
      }}
      onClose={saving ? undefined : onClose}
      aria-labelledby={titleId}
    >
      <DialogTitle
        id={`${titleId}-header`}
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          flexWrap: "wrap",
        }}
      >
        <Typography id={titleId} component="span" variant="inherit">
          {t("taskLists.colorTitle")}
        </Typography>
        <Button
          size="small"
          color="inherit"
          aria-pressed={selected === null}
          disabled={saving}
          onClick={() => onSelect(null)}
        >
          {t("taskLists.noColor")}
        </Button>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2.5}>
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
                    onClick={() => onSelect(value)}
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
              onSelect(Number.parseInt(custom.slice(1), 16), custom);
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
      </DialogContent>
    </Dialog>
  );
}
