import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createTask,
  taskItemsKey,
  taskListsKey,
  type CreateTaskInput,
} from "./tasksApi";
import useTaskDueDatePreferences from "./useTaskDueDatePreferences";
import useTaskRequest from "./useTaskRequest";

export default function useTaskCreation(
  ownerId: string,
  requestToken: string,
  onCreated: () => void,
) {
  const client = useQueryClient();
  const request = useTaskRequest(requestToken);
  const { rememberDueDateChoice } = useTaskDueDatePreferences();
  const creation = useMutation({
    meta: { errorTitle: "tasks.createError" },
    mutationFn: ({
      input,
    }: {
      input: CreateTaskInput;
      autoListDueDateChoice?: string;
    }) => createTask(input, request()),
    onSuccess: async ({ listId }, { autoListDueDateChoice }) => {
      onCreated();
      if (autoListDueDateChoice !== undefined) {
        rememberDueDateChoice(listId, autoListDueDateChoice);
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: [...taskListsKey, ownerId] }),
        client.invalidateQueries({ queryKey: [...taskItemsKey, ownerId] }),
      ]);
    },
  });

  return {
    saving: creation.isPending,
    reset: creation.reset,
    save: (input: CreateTaskInput, autoListDueDateChoice?: string) =>
      creation.mutate({ input, autoListDueDateChoice }),
  };
}
