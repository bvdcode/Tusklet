import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material";
import { useId } from "react";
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
  const { t } = useTranslation();
  const titleId = useId();

  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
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
      <DialogContent>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "repeat(3, minmax(0, 1fr))",
              sm: "repeat(4, minmax(0, 1fr))",
            },
            gap: 1,
            pt: 0.5,
          }}
        >
          {taskListIcons.map(({ id, Icon }) => (
            <Button
              key={id}
              aria-pressed={selected === id}
              disabled={saving}
              onClick={() => onSelect(id)}
              sx={{
                minWidth: 0,
                flexDirection: "column",
                gap: 0.5,
                px: 0.5,
                overflowWrap: "anywhere",
                "&[aria-pressed='true']": { bgcolor: "action.selected" },
              }}
            >
              <Icon />
              <Typography variant="caption" sx={{ color: "text.primary" }}>
                {t(`taskLists.icons.${id}`)}
              </Typography>
            </Button>
          ))}
        </Box>
      </DialogContent>
    </Dialog>
  );
}
