import { Stack, Typography } from "@mui/material";
import TaskCreateFab from "./TaskCreateFab";

export default function TaskEmptyState({
  label,
  onCreate,
}: {
  label: string;
  onCreate?: () => void;
}) {
  return (
    <Stack
      spacing={2.5}
      sx={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        textAlign: "center",
        px: 2,
      }}
    >
      <Typography component="h2" variant="h6">
        {label}
      </Typography>
      {onCreate && <TaskCreateFab centered onCreate={onCreate} />}
    </Stack>
  );
}
