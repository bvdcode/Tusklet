export const tasksPath = "/tasks";
export const invitationRoute = "/invite/:token";
export const taskListsPath = "/lists";
export const fromTaskWorkspace = "task-workspace";

export function isTaskDueFilter(
  value: string | null,
): value is "today" | "overdue" | "today-and-overdue" {
  return (
    value === "today" || value === "overdue" || value === "today-and-overdue"
  );
}

export type TaskDueFilter = "today" | "overdue" | "today-and-overdue";

export function taskPath(taskId: string) {
  return `${tasksPath}/${encodeURIComponent(taskId)}`;
}
