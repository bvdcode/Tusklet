import { expect, test } from "vitest";
import { createTaskItem } from "../../test/taskWorkspace";
import { arrangeTasks, type TaskOrder, type TaskRow } from "./taskView";

const labels = { open: "To do", completed: "Completed" };
const order: TaskOrder = { sorting: "dueDate", openTasksFirst: true };

function row(
  id: string,
  listId: string,
  isCompleted: boolean,
  dueDate: string | null,
): TaskRow {
  return {
    ...createTaskItem(id, id),
    listId,
    listName: listId,
    canMove: true,
    isCompleted,
    dueDate,
  };
}

const tasks = [
  row("done", "work", true, "2026-01-01"),
  row("later", "home", false, "2026-01-03"),
  row("undated", "work", false, null),
  row("done-undated", "home", true, null),
  row("soon", "home", false, "2026-01-02"),
  row("also-done", "work", true, "2026-01-02"),
];

test("orders open and completed tasks separately by due date without headings", () => {
  const groups = arrangeTasks(tasks, "none", order, "en", labels);
  expect(groups).toHaveLength(1);
  expect(groups[0].title).toBeUndefined();
  expect(groups[0].tasks.map((task) => task.id)).toEqual([
    "soon",
    "later",
    "undated",
    "done",
    "also-done",
    "done-undated",
  ]);
});

test("keeps list order and puts open tasks first inside each list", () => {
  const groups = arrangeTasks(tasks, "list", order, "en", labels);
  expect(groups.map((group) => group.id)).toEqual(["work", "home"]);
  expect(groups.map((group) => group.tasks.map((task) => task.id))).toEqual([
    ["undated", "done", "also-done"],
    ["soon", "later", "done-undated"],
  ]);
});
