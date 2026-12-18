import type { RowTransition } from "../../shared/useRowTransitions";
import type { TaskItem } from "./tasksApi";

export const groupingOptions = ["none", "list", "status"] as const;
export const sortingOptions = [
  "listOrder",
  "title",
  "dueDate",
  "importance",
] as const;

export type TaskGrouping = (typeof groupingOptions)[number];
export type TaskSorting = (typeof sortingOptions)[number];

export type TaskRow = TaskItem & { listName: string; canMove: boolean };

export type TaskListEntry = {
  id: string;
  groupId: string;
  transition?: RowTransition;
} & (
  | { kind: "heading"; title: string }
  | {
      kind: "task";
      task: TaskRow;
      itemId: string;
      last: boolean;
      groupTitle?: string;
    }
);

export type TaskGroupHeading = { id: string; title: string; index: number };

export function searchTasks(
  rows: TaskRow[],
  query: string,
  language: string | undefined,
) {
  const term = query.trim().toLocaleLowerCase(language);
  if (!term) {
    return rows;
  }
  return rows.filter((task) =>
    [
      task.title,
      task.note,
      ...task.links.flatMap(({ url, displayName }) => [url, displayName]),
    ].some((text) => text?.toLocaleLowerCase(language).includes(term)),
  );
}

function taskOrderKey(task: TaskRow, sorting: TaskSorting) {
  switch (sorting) {
    case "listOrder":
      return "";
    case "title":
      return task.title;
    case "dueDate":
      return task.dueDate;
    case "importance":
      return task.isImportant;
  }
}

export function flattenTaskGroups(
  groups: { id: string; title?: string; tasks: TaskRow[] }[],
  sorting: TaskSorting,
) {
  const entries: TaskListEntry[] = [];
  groups.forEach(({ id: groupId, title, tasks }, groupIndex) => {
    if (title && groupIndex > 0) {
      entries.push({
        id: `heading:${groupId}`,
        kind: "heading",
        groupId,
        title,
      });
    }
    tasks.forEach((task, index) => {
      entries.push({
        id: `${task.id}:${groupId}:${task.listId}:${taskOrderKey(task, sorting)}`,
        kind: "task",
        itemId: task.id,
        groupId,
        groupTitle: index === 0 ? title : undefined,
        task,
        last: index === tasks.length - 1,
      });
    });
  });
  return entries;
}

export function presentTaskRows(
  rows: TaskListEntry[],
  transitions: ReadonlyMap<string, RowTransition>,
) {
  const headings: TaskGroupHeading[] = [];
  const entries = rows.map((row, index) => {
    const transition = transitions.get(row.id);
    if (transition !== "exit" && row.kind === "task" && row.groupTitle) {
      headings.push({ id: row.groupId, title: row.groupTitle, index });
    }
    return transition ? { ...row, transition } : row;
  });
  return { entries, headings };
}

export function arrangeTasks(
  rows: TaskRow[],
  grouping: TaskGrouping,
  sorting: TaskSorting,
  language: string | undefined,
  labels: { open: string; completed: string; noList: string },
) {
  const tasks = sortTasks(rows, sorting, language);
  switch (grouping) {
    case "none":
      return [{ id: "all", title: undefined, tasks }];
    case "status":
      return [
        {
          id: "open",
          title: labels.open,
          tasks: tasks.filter((task) => !task.isCompleted),
        },
        {
          id: "completed",
          title: labels.completed,
          tasks: tasks.filter((task) => task.isCompleted),
        },
      ];
    case "list": {
      const lists = new Map<
        string,
        { id: string; title: string; tasks: TaskRow[] }
      >();
      for (const task of rows) {
        if (!lists.has(task.listId)) {
          lists.set(task.listId, {
            id: task.listId,
            title: task.listName || labels.noList,
            tasks: [],
          });
        }
      }
      for (const task of tasks) {
        lists.get(task.listId)?.tasks.push(task);
      }
      return [...lists.values()];
    }
  }
}

function sortTasks(
  tasks: TaskRow[],
  sorting: TaskSorting,
  language: string | undefined,
) {
  switch (sorting) {
    case "listOrder":
      return tasks;
    case "title":
      return [...tasks].sort((first, second) =>
        first.title.localeCompare(second.title, language),
      );
    case "dueDate":
      return [...tasks].sort((first, second) => {
        if (first.dueDate === second.dueDate) {
          return 0;
        }
        if (first.dueDate === null) {
          return 1;
        }
        if (second.dueDate === null) {
          return -1;
        }
        return first.dueDate.localeCompare(second.dueDate);
      });
    case "importance":
      return [...tasks].sort(
        (first, second) =>
          Number(second.isImportant) - Number(first.isImportant),
      );
  }
}
