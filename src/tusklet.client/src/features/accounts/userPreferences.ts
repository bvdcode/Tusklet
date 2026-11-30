import { createContext, useContext } from "react";
import type { LanguagePreference } from "../../shared/i18n/languagePreference";
import type { TaskDueDateShortcut } from "../tasks/taskDueDate";
import type { TaskGrouping, TaskSorting } from "../tasks/taskView";

export type UserPreferences = {
  language: LanguagePreference;
  timeZone: string;
  taskGrouping: TaskGrouping;
  taskSorting: TaskSorting;
  taskDueDateShortcut: TaskDueDateShortcut;
  dueTodayReminders: "on" | "off";
  overdueReminders: "on" | "off";
};

type PreferenceKey = keyof UserPreferences;

export type PreferenceChange = {
  [Key in PreferenceKey]: { key: Key; value: UserPreferences[Key] };
}[PreferenceKey];

export const UserPreferencesContext = createContext<{
  preferences: UserPreferences;
  changePreference: (change: PreferenceChange) => void;
  saveError: Error | null;
  retry: () => void;
} | null>(null);

export function useUserPreferences() {
  const context = useContext(UserPreferencesContext);
  if (context === null) {
    throw new Error("User preferences require an authenticated session.");
  }
  return context;
}
