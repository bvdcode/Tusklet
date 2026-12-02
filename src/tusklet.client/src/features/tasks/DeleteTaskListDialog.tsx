import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "@mui/material";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TaskList } from "./tasksApi";

export default function DeleteTaskListDialog({
  list,
  ownerId,
  destinations,
  saving,
  onCancel,
  onDelete,
}: {
  list: TaskList;
  ownerId: string;
  destinations: TaskList[];
  saving: boolean;
  onCancel: () => void;
  onDelete: (destination: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [destination, setDestination] = useState(ownerId);
  const mustMove = list.taskCount !== 0;
  const activeDestination =
    destinations.find((item) => item.id === destination)?.id ?? ownerId;

  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      onClose={saving ? undefined : onCancel}
      aria-labelledby={id}
    >
      <DialogTitle id={id} sx={{ overflowWrap: "anywhere" }}>
        {t("taskLists.deleteTitle", { name: list.name })}
      </DialogTitle>
      {mustMove && (
        <DialogContent>
          <TextField
            select
            fullWidth
            size="small"
            margin="dense"
            label={t("taskLists.moveTo")}
            value={activeDestination}
            disabled={saving}
            onChange={(event) => setDestination(event.target.value)}
          >
            <MenuItem value={ownerId}>{t("tasks.noList")}</MenuItem>
            {destinations.map((item) => (
              <MenuItem value={item.id} key={item.id}>
                {item.name}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
      )}
      <DialogActions>
        <Button color="inherit" disabled={saving} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button
          color="error"
          loading={saving}
          onClick={() => onDelete(mustMove ? activeDestination : "")}
        >
          {t("tasks.deleteAction")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
