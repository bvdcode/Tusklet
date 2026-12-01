import { fetchApi } from "../../shared/apiRequest";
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
  isInbox: boolean;
  taskCount?: number;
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
  progress: TaskProgress | null;
  startsAt: string | null;
  reminderAt: string | null;
  reminderEnabled: boolean | null;
  recurrence: TaskRecurrence | null;
  links: TaskLink[];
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

export type TaskRequest = {
  requestToken: string;
  connectionId: string | null;
};

export const taskListsKey = ["task-lists"];
export const taskItemsKey = ["task-items"];

export function mutationHeaders(request: TaskRequest, json = false) {
  return {
    "X-CSRF-Token": request.requestToken,
    ...(request.connectionId && {
      "X-Tusklet-Connection-Id": request.connectionId,
    }),
    ...(json && { "Content-Type": "application/json" }),
  };
}

export async function readTaskLists(signal: AbortSignal): Promise<TaskList[]> {
  const response = await fetchApi("/api/tasks/lists", { signal });
  return response.json();
}

export async function createTaskList(
  name: string,
  request: TaskRequest,
): Promise<TaskList> {
  const response = await fetchApi("/api/tasks/lists", {
    method: "POST",
    headers: mutationHeaders(request, true),
    body: JSON.stringify({ name }),
  });
  return response.json();
}

export async function reorderTaskList(
  id: string,
  targetId: string,
  before: boolean,
  request: TaskRequest,
): Promise<void> {
  await fetchApi(`/api/tasks/lists/${id}/position`, {
    method: "PUT",
    headers: mutationHeaders(request, true),
    body: JSON.stringify({ targetId, before }),
  });
}

export async function setTaskListIcon(
  id: string,
  icon: TaskListIcon | null,
  request: TaskRequest,
): Promise<void> {
  await fetchApi(`/api/tasks/lists/${id}/icon`, {
    method: "PUT",
    headers: mutationHeaders(request, true),
    body: JSON.stringify({ icon }),
  });
}

export async function renameTaskList(
  id: string,
  name: string,
  request: TaskRequest,
): Promise<void> {
  await fetchApi(`/api/tasks/lists/${id}`, {
    method: "PUT",
    headers: mutationHeaders(request, true),
    body: JSON.stringify({ name }),
  });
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
  await fetchApi(params.size ? `${path}?${params}` : path, {
    method: "DELETE",
    headers: mutationHeaders(request),
  });
}

export async function readTaskItems(
  signal: AbortSignal,
  listId?: string,
  archived = false,
): Promise<TaskItem[]> {
  const params = new URLSearchParams();
  if (listId) {
    params.set("listId", listId);
  }
  if (archived) {
    params.set("archived", "true");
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
  const response = await fetchApi("/api/tasks", {
    method: "POST",
    headers: mutationHeaders(request, true),
    body: JSON.stringify(input),
  });
  return response.json();
}

export async function setTaskCompletion(
  id: string,
  isCompleted: boolean,
  request: TaskRequest,
): Promise<void> {
  await fetchApi(`/api/tasks/${id}/completion`, {
    method: "PUT",
    headers: mutationHeaders(request, true),
    body: JSON.stringify({ isCompleted }),
  });
}

export async function createTaskStep(
  taskId: string,
  title: string,
  request: TaskRequest,
): Promise<TaskStep> {
  const response = await fetchApi(`/api/tasks/${taskId}/steps`, {
    method: "POST",
    headers: mutationHeaders(request, true),
    body: JSON.stringify({ title }),
  });
  return response.json();
}

export async function setTaskStepCompletion(
  taskId: string,
  stepId: string,
  isCompleted: boolean,
  request: TaskRequest,
): Promise<{ taskCompleted: boolean }> {
  const response = await fetchApi(
    `/api/tasks/${taskId}/steps/${stepId}/completion`,
    {
      method: "PUT",
      headers: mutationHeaders(request, true),
      body: JSON.stringify({ isCompleted }),
    },
  );
  return response.json();
}

export async function renameTaskStep(
  taskId: string,
  stepId: string,
  title: string,
  request: TaskRequest,
): Promise<void> {
  await fetchApi(`/api/tasks/${taskId}/steps/${stepId}`, {
    method: "PATCH",
    headers: mutationHeaders(request, true),
    body: JSON.stringify({ title }),
  });
}

export async function deleteTaskStep(
  taskId: string,
  stepId: string,
  request: TaskRequest,
): Promise<void> {
  await fetchApi(`/api/tasks/${taskId}/steps/${stepId}`, {
    method: "DELETE",
    headers: mutationHeaders(request),
  });
}

export async function updateTask(
  id: string,
  input: UpdateTaskInput,
  request: TaskRequest,
): Promise<void> {
  await fetchApi(`/api/tasks/${id}`, {
    method: "PATCH",
    headers: mutationHeaders(request, true),
    body: JSON.stringify(input),
  });
}

export async function deleteTask(
  id: string,
  request: TaskRequest,
): Promise<void> {
  await fetchApi(`/api/tasks/${id}`, {
    method: "DELETE",
    headers: mutationHeaders(request),
  });
}

export async function importTasks(
  file: File,
  request: TaskRequest,
  preview: boolean,
): Promise<TaskImportReport> {
  const body = new FormData();
  body.set("file", file);
  const response = await fetchApi(`/api/tasks/import?preview=${preview}`, {
    method: "POST",
    headers: mutationHeaders(request),
    body,
  });
  return response.json();
}
