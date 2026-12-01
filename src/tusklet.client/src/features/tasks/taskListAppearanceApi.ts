import { fetchApi } from "../../shared/apiRequest";
import type { TaskListIcon } from "./taskListIcons";
import { mutationHeaders, type TaskRequest } from "./tasksApi";

type AppearanceChange =
  | { field: "icon"; value: TaskListIcon | null }
  | { field: "color"; value: number | null };

export async function setTaskListAppearance(
  id: string,
  change: AppearanceChange,
  request: TaskRequest,
): Promise<void> {
  await fetchApi(`/api/tasks/lists/${id}/${change.field}`, {
    method: "PUT",
    headers: mutationHeaders(request, true),
    body: JSON.stringify({ [change.field]: change.value }),
  });
}
