import { createContext, useContext } from "react";
import type { LanguagePreference } from "../../shared/i18n/languagePreference";
import type { TaskGrouping, TaskSorting } from "../tasks/taskView";

type AccountPreferences = {
  language: LanguagePreference;
  timeZone: string;
  taskGrouping: TaskGrouping;
  taskSorting: TaskSorting;
  openTasksFirst: "on" | "off";
  taskListId: string;
  defaultTaskListId: string;
  lastTaskListColor: string;
  dueTodayReminders: "on" | "off";
  overdueReminders: "on" | "off";
  sharedTaskAddedNotifications: "on" | "off";
  taskCompletedNotifications: "on" | "off";
};

export type TaskDueDatePreferenceKey = `taskDueDate.${string}`;
export type UserPreferences = AccountPreferences &
  Partial<Record<TaskDueDatePreferenceKey, string>>;

type PreferenceKey = keyof AccountPreferences;

export type PreferenceChange =
  | {
      [Key in PreferenceKey]: { key: Key; value: AccountPreferences[Key] };
    }[PreferenceKey]
  | { key: TaskDueDatePreferenceKey; value: string };

export const UserPreferencesContext = createContext<{
  preferences: UserPreferences;
  today: string;
  changePreference: (change: PreferenceChange) => Promise<void>;
} | null>(null);

export function useUserPreferences() {
  const context = useContext(UserPreferencesContext);
  if (context === null) {
    throw new Error("User preferences require an authenticated session.");
  }
  return context;
}
