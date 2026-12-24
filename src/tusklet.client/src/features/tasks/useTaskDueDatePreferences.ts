import {
  useUserPreferences,
  type TaskDueDatePreferenceKey,
} from "../accounts/userPreferences";

function preferenceKey(listId: string): TaskDueDatePreferenceKey {
  return `taskDueDate.${listId}`;
}

export default function useTaskDueDatePreferences() {
  const { preferences, changePreference } = useUserPreferences();

  function dueDateChoiceFor(listId: string | null) {
    return (listId && preferences[preferenceKey(listId)]) || "none";
  }

  function rememberDueDateChoice(listId: string, choice: string) {
    const key = preferenceKey(listId);
    if (preferences[key] !== choice) {
      void changePreference({ key, value: choice });
    }
  }

  return { dueDateChoiceFor, rememberDueDateChoice };
}
