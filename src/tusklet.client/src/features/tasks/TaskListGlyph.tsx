import { taskListIcons, type TaskListIcon } from "./taskListIcons";

export default function TaskListGlyph({ icon }: { icon: TaskListIcon | null }) {
  const match = taskListIcons.find(({ id }) => id === icon);
  return match ? (
    <match.Icon
      fontSize="small"
      color="primary"
      sx={{ flexShrink: 0, marginInlineEnd: 1, verticalAlign: "middle" }}
    />
  ) : null;
}
