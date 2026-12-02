import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { readTaskItems, taskItemsKey, type TaskItem } from "./tasksApi";
import type { TaskRow } from "./taskView";

export default function useSelectedTask(
  ownerId: string,
  taskId: string | null,
  {
    rows,
    toRow,
    loading,
  }: {
    rows: TaskRow[];
    toRow: (item: TaskItem) => TaskRow | undefined;
    loading: boolean;
  },
) {
  const visibleTask = taskId ? rows.find(({ id }) => id === taskId) : undefined;
  const client = useQueryClient();
  const itemsKey = [...taskItemsKey, ownerId];
  const selected = useQuery<TaskItem[]>({
    queryKey: [...itemsKey, "detail", taskId],
    queryFn: taskId
      ? ({ signal }) => readTaskItems(signal, undefined, false, taskId)
      : skipToken,
    enabled: !visibleTask && !loading,
    retry: false,
    placeholderData: () => {
      if (!taskId || visibleTask) {
        return undefined;
      }
      let latest: TaskItem | undefined;
      let updatedAt = 0;
      for (const [key, items] of client.getQueriesData<TaskItem[]>({
        queryKey: itemsKey,
      })) {
        const timestamp = client.getQueryState(key)?.dataUpdatedAt ?? 0;
        if (timestamp >= updatedAt) {
          const item = items?.find(({ id }) => id === taskId);
          if (item) {
            latest = item;
            updatedAt = timestamp;
          }
        }
      }
      return latest ? [latest] : undefined;
    },
  });
  const item = selected.data?.find(({ id }) => id === taskId);
  return visibleTask ?? (item && toRow(item));
}
