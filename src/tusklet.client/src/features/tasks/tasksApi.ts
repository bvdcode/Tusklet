import { fetchApi } from "../../shared/apiRequest";
import {
  mutationJson,
  mutationRequest,
  type TaskRequest,
} from "./taskApiRequest";
import type { TaskListIcon } from "./taskListIcons";

export type TaskImportReport = {
  lists: number;
  tasks: number;
  completed: number;
  steps: number;
  attachments: number;
  newLists: number;
  newTasks: number;
  unsupportedTasks: number;
  sharedLists: number;
  restoredTasks: number;
  links: number;
};

export type TaskList = {
  id: string;
  name: string;
  icon: TaskListIcon | null;
  color: number | null;
  taskCount?: number;
  openTaskCount: number;
  isMember?: boolean;
  isShared?: boolean;
};

export type TaskProgress =
  "NotStarted" | "InProgress" | "WaitingOnOthers" | "Deferred";

export type TaskRecurrence = {
  pattern: {
    type:
      | "daily"
      | "weekly"
      | "absoluteMonthly"
      | "relativeMonthly"
      | "absoluteYearly"
      | "relativeYearly";
    interval: number;
    daysOfWeek?: (
      | "sunday"
      | "monday"
      | "tuesday"
      | "wednesday"
      | "thursday"
      | "friday"
      | "saturday"
    )[];
    dayOfMonth?: number;
    month?: number;
    index?: "first" | "second" | "third" | "fourth" | "last";
  };
  range: {
    type: "noEnd" | "endDate" | "numbered";
    startDate: string;
    endDate?: string;
    numberOfOccurrences?: number;
  };
};

export type TaskLink = {
  id: string;
  url: string;
  displayName: string | null;
  applicationName: string | null;
};

export type TaskStep = { id: string; title: string; isCompleted: boolean };

export type TaskItem = {
  id: string;
  listId: string;
  title: string;
  note: string | null;
  dueDate: string | null;
  archivedAt: string | null;
  isImportant: boolean;
  isCompleted: boolean;
  completedAt: string | null;
  completedBy: string | null;
  progress: TaskProgress | null;
  startsAt: string | null;
  reminderAt: string | null;
  reminderEnabled: boolean | null;
  recurrence: TaskRecurrence | null;
  links: TaskLink[];
  attachments: { id: string; fileName: string }[];
  steps: TaskStep[];
};

export type CreateTaskInput = {
  listId: string | null;
  title: string;
  note: string | null;
  dueDate: string | null;
  isImportant: boolean;
};

export type UpdateTaskInput = Partial<Omit<CreateTaskInput, "listId">> & {
  listId?: string;
  expectedListId?: string;
  isArchived?: boolean;
  reminder?: { at: string | null; timeZone: string };
};

export { mutationHeaders } from "./taskApiRequest";
export type { TaskRequest } from "./taskApiRequest";

export const taskListsKey = ["task-lists"];
export const taskItemsKey = ["task-items"];
export const maxTaskListNameLength = 40;

export async function readTaskLists(signal: AbortSignal): Promise<TaskList[]> {
  const response = await fetchApi("/api/tasks/lists", { signal });
  return response.json();
}

export async function createTaskList(
  name: string,
  request: TaskRequest,
): Promise<TaskList> {
  return mutationJson<TaskList>("/api/tasks/lists", "POST", request, { name });
}

export async function reorderTaskList(
  id: string,
  targetId: string,
  before: boolean,
  request: TaskRequest,
): Promise<void> {
  await mutationRequest(`/api/tasks/lists/${id}/position`, "PUT", request, {
    targetId,
    before,
  });
}

export async function renameTaskList(
  id: string,
  name: string,
  request: TaskRequest,
): Promise<void> {
  await mutationRequest(`/api/tasks/lists/${id}`, "PUT", request, { name });
}

export async function deleteTaskList(
  id: string,
  destination: string,
  request: TaskRequest,
): Promise<void> {
  const params = new URLSearchParams();
  if (destination) {
    params.set("moveToListId", destination);
  }
  const path = `/api/tasks/lists/${id}`;
  await mutationRequest(
    params.size ? `${path}?${params}` : path,
    "DELETE",
    request,
  );
}

export async function readTaskItems(
  signal: AbortSignal,
  listId?: string,
  archived = false,
  taskId?: string,
): Promise<TaskItem[]> {
  const params = new URLSearchParams();
  if (listId) {
    params.set("listId", listId);
  }
  if (archived) {
    params.set("archived", "true");
  }
  if (taskId) {
    params.set("taskId", taskId);
  }
  const response = await fetchApi(
    params.size ? `/api/tasks?${params}` : "/api/tasks",
    { signal },
  );
  return response.json();
}

export async function createTask(
  input: CreateTaskInput,
  request: TaskRequest,
): Promise<{ listId: string }> {
  return mutationJson<{ listId: string }>("/api/tasks", "POST", request, input);
}

export async function setTaskCompletion(
  id: string,
  isCompleted: boolean,
  request: TaskRequest,
): Promise<void> {
  await mutationRequest(`/api/tasks/${id}/completion`, "PUT", request, {
    isCompleted,
  });
}

export async function createTaskStep(
  taskId: string,
  title: string,
  request: TaskRequest,
): Promise<TaskStep> {
  return mutationJson<TaskStep>(`/api/tasks/${taskId}/steps`, "POST", request, {
    title,
  });
}

export async function setTaskStepCompletion(
  taskId: string,
  stepId: string,
  isCompleted: boolean,
  request: TaskRequest,
): Promise<{ taskCompleted: boolean; taskReopened: boolean }> {
  return mutationJson<{ taskCompleted: boolean; taskReopened: boolean }>(
    `/api/tasks/${taskId}/steps/${stepId}/completion`,
    "PUT",
    request,
    { isCompleted },
  );
}

export async function renameTaskStep(
  taskId: string,
  stepId: string,
  title: string,
  request: TaskRequest,
): Promise<void> {
  await mutationRequest(
    `/api/tasks/${taskId}/steps/${stepId}`,
    "PATCH",
    request,
    {
      title,
    },
  );
}

export async function deleteTaskStep(
  taskId: string,
  stepId: string,
  request: TaskRequest,
): Promise<void> {
  await mutationRequest(
    `/api/tasks/${taskId}/steps/${stepId}`,
    "DELETE",
    request,
  );
}

export async function updateTask(
  id: string,
  input: UpdateTaskInput,
  request: TaskRequest,
): Promise<void> {
  await mutationRequest(`/api/tasks/${id}`, "PATCH", request, input);
}

export async function deleteTask(
  id: string,
  request: TaskRequest,
): Promise<void> {
  await mutationRequest(`/api/tasks/${id}`, "DELETE", request);
}

export async function importTasks(
  file: File,
  request: TaskRequest,
  preview: boolean,
): Promise<TaskImportReport> {
  const body = new FormData();
  body.set("file", file);
  const response = await mutationRequest(
    `/api/tasks/import?preview=${preview}`,
    "POST",
    request,
    body,
  );
  return response.json();
}
