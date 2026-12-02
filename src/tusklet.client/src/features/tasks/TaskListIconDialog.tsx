import SearchRounded from "@mui/icons-material/SearchRounded";
import PaletteOutlined from "@mui/icons-material/PaletteOutlined";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { searchTaskListIcons } from "./searchTaskListIcons";
import { taskListColorHex, taskListColorText } from "./taskListColor";
import TaskListColorPicker from "./TaskListColorPicker";
import { taskListIcons, type TaskListIcon } from "./taskListIcons";

export default function TaskListIconDialog({
  selected,
  color,
  lastCustomColor,
  saving,
  onSelect,
  onColor,
  onClose,
}: {
  selected: TaskListIcon | null;
  color: number | null;
  lastCustomColor: string;
  saving: boolean;
  onSelect: (icon: TaskListIcon | null) => void;
  onColor: (
    color: number | null,
    customColor: string | undefined,
    onSaved: () => void,
  ) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const colorId = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [colorAnchor, setColorAnchor] = useState<HTMLElement | null>(null);
  const hex = typeof color === "number" ? taskListColorHex(color) : undefined;
  const icons = searchTaskListIcons(
    taskListIcons.map((icon) => ({
      ...icon,
      label: t(`taskLists.icons.${icon.id}`),
    })),
    search,
  );

  function focusSearch() {
    const input = searchInput.current;
    if (
      input &&
      input.closest('[role="dialog"]') === input.ownerDocument.activeElement
    ) {
      input.focus({ preventScroll: true });
    }
  }

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      slotProps={{
        transition: { onEntered: focusSearch },
        paper: {
          sx: (theme) => ({
            height: { xs: "42rem", sm: "48rem" },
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
          {t("taskLists.iconTitle")}
        </Typography>
        <Button
          size="small"
          color="inherit"
          aria-pressed={selected === null}
          disabled={saving}
          onClick={() => onSelect(null)}
        >
          {t("taskLists.noIcon")}
        </Button>
      </DialogTitle>
      <Stack
        direction="row"
        spacing={1}
        sx={{ px: 3, pb: 1.5, alignItems: "center" }}
      >
        <TextField
          autoFocus
          inputRef={searchInput}
          fullWidth
          size="small"
          type="search"
          label={t("taskLists.searchIcons")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          slotProps={{
            inputLabel: { sx: { "&.Mui-focused": { color: "text.primary" } } },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRounded fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
        <Tooltip title={t("taskLists.colorTitle")}>
          <IconButton
            aria-label={t("taskLists.colorTitle")}
            aria-haspopup="dialog"
            aria-expanded={colorAnchor !== null}
            aria-controls={colorAnchor ? colorId : undefined}
            onClick={(event) => setColorAnchor(event.currentTarget)}
            disabled={saving}
            sx={(theme) => ({
              flexShrink: 0,
              color: hex ? taskListColorText(theme, hex) : undefined,
              bgcolor: hex,
              "&:hover": { bgcolor: hex },
            })}
          >
            <PaletteOutlined fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      <DialogContent>
        {icons.length === 0 && (
          <Typography role="status" color="text.secondary" variant="body2">
            {t("taskLists.noMatchingIcons")}
          </Typography>
        )}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "repeat(3, minmax(0, 1fr))",
              sm: "repeat(5, minmax(0, 1fr))",
            },
            gap: 1,
            pt: 0.5,
          }}
        >
          {icons.map(({ id, Icon, label }) => (
            <Button
              key={id}
              aria-pressed={selected === id}
              disabled={saving}
              onClick={() => onSelect(id)}
              sx={{
                minWidth: 0,
                flexDirection: "column",
                justifyContent: "flex-start",
                gap: 0.5,
                px: 0.5,
                textTransform: "none",
                overflowWrap: "anywhere",
                "&[aria-pressed='true']": { bgcolor: "action.selected" },
              }}
            >
              <Icon
                sx={
                  selected === id && hex
                    ? (theme) => ({
                        bgcolor: hex,
                        color: taskListColorText(theme, hex),
                        borderRadius: 0.5,
                        p: 0.25,
                      })
                    : undefined
                }
              />
              <Typography variant="caption" sx={{ color: "text.primary" }}>
                {label}
              </Typography>
            </Button>
          ))}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" disabled={saving} onClick={onClose}>
          {t("common.close")}
        </Button>
      </DialogActions>
      {colorAnchor && (
        <TaskListColorPicker
          id={colorId}
          anchor={colorAnchor}
          selected={color}
          lastCustomColor={lastCustomColor}
          saving={saving}
          onSelect={onColor}
          onClose={() => setColorAnchor(null)}
        />
      )}
    </Dialog>
  );
}
