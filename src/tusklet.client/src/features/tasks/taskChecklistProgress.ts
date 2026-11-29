import type { TFunction } from "i18next";
import type { TaskStep } from "./tasksApi";

export function taskChecklistProgress(steps: TaskStep[], t: TFunction) {
  if (steps.length > 0) {
    return t("tasks.checklist.progress", {
      completed: steps.filter(({ isCompleted }) => isCompleted).length,
      total: steps.length,
    });
  }
}
