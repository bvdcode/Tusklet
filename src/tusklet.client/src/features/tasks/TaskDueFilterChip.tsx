import { Box, Chip } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { TaskDueFilter } from "./taskRoutes";

export default function TaskDueFilterChip({
  filter,
  clear,
}: {
  filter: TaskDueFilter | null;
  clear: () => void;
}) {
  const { t } = useTranslation();
  return (
    filter && (
      <Box sx={{ px: { xs: 2, sm: 0 }, pt: { xs: 1, sm: 0 } }}>
        <Chip
          label={t(`tasks.dueFilter.${filter}`)}
          size="small"
          onDelete={clear}
        />
      </Box>
    )
  );
}
