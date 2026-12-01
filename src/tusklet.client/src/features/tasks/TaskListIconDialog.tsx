import SearchRounded from "@mui/icons-material/SearchRounded";
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  InputAdornment,
  TextField,
  Typography,
} from "@mui/material";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { taskListIcons, type TaskListIcon } from "./taskListIcons";

export default function TaskListIconDialog({
  selected,
  saving,
  onSelect,
  onClose,
}: {
  selected: TaskListIcon | null;
  saving: boolean;
  onSelect: (icon: TaskListIcon | null) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase(i18n.language);
  const icons = taskListIcons
    .map((icon) => ({ ...icon, label: t(`taskLists.icons.${icon.id}`) }))
    .filter(({ label }) =>
      label.toLocaleLowerCase(i18n.language).includes(query),
    );

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      slotProps={{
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
      <Box sx={{ px: 3, pb: 1.5 }}>
        <TextField
          fullWidth
          size="small"
          type="search"
          label={t("taskLists.searchIcons")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRounded fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>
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
              <Icon />
              <Typography variant="caption" sx={{ color: "text.primary" }}>
                {label}
              </Typography>
            </Button>
          ))}
        </Box>
      </DialogContent>
    </Dialog>
  );
}
