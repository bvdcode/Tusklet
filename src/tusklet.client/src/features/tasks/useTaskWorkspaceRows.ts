import { useMediaQuery, useTheme } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import useRowTransitions from "../../shared/useRowTransitions";
import {
  readTaskItems,
  taskItemsKey,
  type TaskItem,
  type TaskList,
} from "./tasksApi";
import type { TaskDueFilter } from "./taskRoutes";
import {
  arrangeTasks,
  flattenTaskGroups,
  presentTaskRows,
  searchTasks,
  type TaskGrouping,
  type TaskRow,
  type TaskSorting,
} from "./taskView";

export default function useTaskWorkspaceRows(
  ownerId: string,
  lists: TaskList[] | undefined,
  active: TaskList | undefined,
  grouping: TaskGrouping,
  sorting: TaskSorting,
  search: string,
  listsPending: boolean,
  {
    listId: requestedListId,
    archived,
    filter: dueFilter,
    today,
  }: {
    listId: string;
    archived: boolean;
    filter: TaskDueFilter | null;
    today: string;
  },
) {
  const { t, i18n } = useTranslation();
  const listId = active?.id;
  const items = useQuery({
    queryKey: [
      ...taskItemsKey,
      ownerId,
      listId ?? null,
      ...(archived ? ["archived"] : []),
    ],
    queryFn: ({ signal }) => readTaskItems(signal, listId, archived),
    enabled: !requestedListId || lists !== undefined,
    retry: false,
  });
  const loading = listsPending || items.isPending;
  const listsById = useMemo(
    () => new Map(lists?.map((list) => [list.id, list])),
    [lists],
  );
  const namedDestinationCount =
    lists?.filter((list) => !list.isMember && !list.isInbox).length ?? 0;
  const toRow = useCallback(
    (item: TaskItem): TaskRow | undefined => {
      const list = listsById.get(item.listId);
      if (list) {
        return {
          ...item,
          listName: list.isInbox ? "" : list.name,
          canMove:
            !list.isMember && namedDestinationCount > (list.isInbox ? 0 : 1),
        };
      }
      return undefined;
    },
    [listsById, namedDestinationCount],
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
        sorting,
        language,
        {
          open: t("tasks.open"),
          completed: t("tasks.completed"),
          noList: t("tasks.noList"),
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
    [dueFilter, grouping, language, rows, search, sorting, t, today],
  );
  const visible = useMemo(
    () => flattenTaskGroups(groups, sorting),
    [groups, sorting],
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
      sorting,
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
