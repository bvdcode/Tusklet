import { useMediaQuery, useTheme } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import useRowTransitions from "../../shared/useRowTransitions";
import { readTaskItems, type TaskItem, type TaskList } from "./tasksApi";
import { taskCollectionKey } from "./taskCache";
import type { TaskDueFilter } from "./taskRoutes";
import {
  arrangeTasks,
  flattenTaskGroups,
  presentTaskRows,
  searchTasks,
  type TaskGrouping,
  type TaskOrder,
  type TaskRow,
} from "./taskView";

export default function useTaskWorkspaceRows(
  ownerId: string,
  lists: TaskList[] | undefined,
  active: TaskList | undefined,
  grouping: TaskGrouping,
  { sorting, openTasksFirst }: TaskOrder,
  search: string,
  listsPending: boolean,
  {
    listId: requestedListId,
    archived,
    filter: dueFilter,
    today,
    inlineGroups,
  }: {
    listId: string;
    archived: boolean;
    filter: TaskDueFilter | null;
    today: string;
    inlineGroups: boolean;
  },
) {
  const { t, i18n } = useTranslation();
  const listId = active?.id;
  const items = useQuery({
    queryKey: taskCollectionKey(ownerId, listId, archived),
    queryFn: ({ signal }) => readTaskItems(signal, listId, archived),
    enabled: !requestedListId || lists !== undefined,
    retry: false,
  });
  const loading = listsPending || items.isPending;
  const listsById = useMemo(
    () => new Map(lists?.map((list) => [list.id, list])),
    [lists],
  );
  const canMove = (lists?.filter((list) => !list.isMember).length ?? 0) > 1;
  const toRow = useCallback(
    (item: TaskItem): TaskRow | undefined => {
      const list = listsById.get(item.listId);
      if (list) {
        return {
          ...item,
          listName: list.name,
          canMove: !list.isMember && canMove,
        };
      }
      return undefined;
    },
    [listsById, canMove],
  );
  const rows = useMemo(
    () =>
      loading
        ? []
        : (items.data ?? []).map(toRow).filter((row) => row !== undefined),
    [items.data, loading, toRow],
  );
  const language = i18n.resolvedLanguage;
  const groups = useMemo(
    () =>
      arrangeTasks(
        searchTasks(
          dueFilter
            ? rows.filter((task) => matchesDueFilter(task, dueFilter, today))
            : rows,
          search,
          language,
        ),
        grouping,
        { sorting, openTasksFirst },
        language,
        {
          open: t("tasks.open"),
          completed: t("tasks.completed"),
        },
      )
        .filter((group) => group.tasks.length > 0)
        .map((group) => ({
          ...group,
          title:
            grouping === "status"
              ? t("tasks.statusGroupTitle", {
                  status: group.title,
                  taskCount: group.tasks.length,
                })
              : group.title,
        })),
    [
      dueFilter,
      grouping,
      language,
      openTasksFirst,
      rows,
      search,
      sorting,
      t,
      today,
    ],
  );
  const visible = useMemo(
    () => flattenTaskGroups(groups, { sorting, openTasksFirst }, inlineGroups),
    [groups, sorting, openTasksFirst, inlineGroups],
  );
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const { duration } = useTheme().transitions;
  const presentation = useRowTransitions(
    loading || !items.data ? undefined : visible,
    [
      ownerId,
      listId,
      archived,
      dueFilter,
      grouping,
      inlineGroups,
      sorting,
      openTasksFirst,
      language,
      search,
    ].join(":"),
    reducedMotion ? duration.shortest : duration.standard,
  );
  const { entries, headings } = useMemo(
    () => presentTaskRows(presentation.rows, presentation.transitions),
    [presentation.rows, presentation.transitions],
  );

  return {
    rows,
    entries,
    headings,
    toRow,
    rowTransitionDuration: presentation.duration,
    loading,
    loadError: items.isLoadingError ? items.error : null,
    retryItems: items.isLoadingError ? items.refetch : undefined,
  };
}

function matchesDueFilter(task: TaskRow, filter: TaskDueFilter, today: string) {
  if (task.isCompleted || !task.dueDate) {
    return false;
  }
  switch (filter) {
    case "today":
      return task.dueDate === today;
    case "overdue":
      return task.dueDate < today;
    case "today-and-overdue":
      return task.dueDate <= today;
  }
}
