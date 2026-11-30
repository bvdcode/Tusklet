import { Box, Chip } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { TaskDueFilter } from "./taskRoutes";

export default function TaskFilterChip({
  label,
  clear,
}: {
  label: "tasks.archive" | `tasks.dueFilter.${TaskDueFilter}` | null;
  clear: () => void;
}) {
  const { t } = useTranslation();
  return (
    label && (
      <Box sx={{ px: { xs: 2, sm: 0 }, pt: { xs: 1, sm: 0 } }}>
        <Chip label={t(label)} size="small" onDelete={clear} />
      </Box>
    )
  );
}
