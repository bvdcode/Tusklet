import { Box } from "@mui/material";
import { taskListColorHex, taskListColorText } from "./taskListColor";
import { taskListIcons, type TaskListIcon } from "./taskListIcons";

export default function TaskListGlyph({
  icon,
  color,
}: {
  icon: TaskListIcon | null;
  color: number | null;
}) {
  const match = taskListIcons.find(({ id }) => id === icon);
  if (typeof color === "number") {
    const hex = taskListColorHex(color);
    return (
      <Box
        component="span"
        aria-hidden="true"
        sx={(theme) => ({
          display: "inline-grid",
          placeItems: "center",
          flexShrink: 0,
          width: match ? 20 : 12,
          height: match ? 20 : 12,
          marginInlineStart: match ? 0 : 0.5,
          marginInlineEnd: match ? 1 : 1.5,
          borderRadius: match ? 0.5 : "50%",
          border: 1,
          borderColor: "text.secondary",
          bgcolor: hex,
          color: taskListColorText(theme, hex),
          verticalAlign: "middle",
        })}
      >
        {match && <match.Icon sx={{ fontSize: 14 }} />}
      </Box>
    );
  }
  return match ? (
    <match.Icon
      fontSize="small"
      color="primary"
      sx={{ flexShrink: 0, marginInlineEnd: 1, verticalAlign: "middle" }}
    />
  ) : null;
}
