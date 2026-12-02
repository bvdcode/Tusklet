import { Box, Paper, Stack, Typography } from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { VirtuosoHandle } from "react-virtuoso";
import PageProgress from "../../shared/PageProgress";
import AccountPageLayout, {
  type AccountPage,
} from "../accounts/AccountPageLayout";
import { useUserPreferences } from "../accounts/userPreferences";
import CreateTaskDialog from "./CreateTaskDialog";
import DeleteTaskDialog from "./DeleteTaskDialog";
import ScrollToTopButton from "./ScrollToTopButton";
import TaskCreateFab from "./TaskCreateFab";
import TaskDetailsPanel from "./TaskDetailsPanel";
import TaskEmptyState from "./TaskEmptyState";
import TaskLoadError from "./TaskLoadError";
import TaskFilterChip from "./TaskFilterChip";
import TaskGroupNavigation from "./TaskGroupNavigation";
import TaskHeaderCenter from "./TaskHeaderCenter";
import TaskListNavigation from "./TaskListNavigation";
import TaskSearchField from "./TaskSearchField";
import TaskVirtualList from "./TaskVirtualList";
import WorkspaceControls from "./WorkspaceControls";
import {
  createTask,
  readTaskLists,
  taskItemsKey,
  taskListsKey,
  type CreateTaskInput,
} from "./tasksApi";
import {
  taskListColumn,
  taskListFrame,
  taskListViewport,
  taskWorkspaceHeading,
  taskWorkspaceLayout,
} from "./taskWorkspaceStyles";
import useTaskCompletion from "./useTaskCompletion";
import useTaskDeletion from "./useTaskDeletion";
import useTaskDetailRoute from "./useTaskDetailRoute";
import useTaskFilters from "./useTaskFilters";
import useTaskListPanel from "./useTaskListPanel";
import useTaskRequest from "./useTaskRequest";
import useTaskWorkspaceRows from "./useTaskWorkspaceRows";
import useTaskWorkspaceShortcuts from "./useTaskWorkspaceShortcuts";
import useWorkspaceTaskUpdates from "./useWorkspaceTaskUpdates";

export default function Workspace(account: AccountPage) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { preferences, changePreference } = useUserPreferences();
  const { taskGrouping, taskSorting, timeZone } = preferences;
  const filters = useTaskFilters(timeZone);
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const searchId = useId();
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const listRef = useRef<VirtuosoHandle>(null);
  const [creating, setCreating] = useState(false);
  const { taskId, getSelectedTaskId, closeDetails, toggleDetails } =
    useTaskDetailRoute();
  const ownerId = account.user.id;
  const requestToken = account.session.requestToken;
  const taskRequest = useTaskRequest(requestToken);
  const listsKey = [...taskListsKey, ownerId];
  const lists = useQuery({
    queryKey: listsKey,
    queryFn: ({ signal }) => readTaskLists(signal),
    retry: false,
  });
  const taskLists = lists.data ?? [];
  const owned = taskLists.filter((list) => !list.isMember);
  const defaultList = owned.find((list) => list.isInbox) ?? owned[0];
  const active = taskLists.find((list) => list.id === filters.listId);
  const taskRows = useTaskWorkspaceRows(
    ownerId,
    lists.data,
    active,
    taskGrouping,
    taskSorting,
    searchOpen ? search : "",
    lists.isPending,
    filters,
  );
  const { rows, entries, headings, loading, retryItems } = taskRows;
  const loadError = lists.isLoadingError ? lists.error : taskRows.loadError;
  const hasEntries = entries.length > 0;
  const currentTask = rows.find((task) => task.id === taskId);
  const listFilter = {
    lists: taskLists,
    activeId: active?.id ?? "",
    onListChange: filters.setListId,
    listPanel: useTaskListPanel(),
  };

  const create = useMutation({
    meta: { errorTitle: "tasks.createError" },
    mutationFn: (input: CreateTaskInput) => createTask(input, taskRequest()),
    onSuccess: async () => {
      setCreating(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: listsKey }),
        queryClient.invalidateQueries({ queryKey: [...taskItemsKey, ownerId] }),
      ]);
    },
  });
  const completion = useTaskCompletion(ownerId, requestToken);
  const deletion = useTaskDeletion(ownerId, requestToken, closeDetails);
  const canCreate = !!lists.data && !filters.archived && !create.isPending;
  const showEmpty = !loading && !loadError && !hasEntries;
  const filtered = (searchOpen && !!search.trim()) || filters.filter !== null;
  const showEmptyCreate = showEmpty && !filtered && !filters.archived;

  function changeSearch(value: string) {
    scroller?.scrollTo({ top: 0, behavior: "instant" });
    setSearch(value);
  }

  function closeSearch() {
    scroller?.scrollTo({ top: 0, behavior: "instant" });
    setSearchOpen(false);
    searchButtonRef.current?.focus();
  }

  function openSearch() {
    if (searchOpen) {
      searchInputRef.current?.focus();
      return;
    }
    changeSearch("");
    setSearchOpen(true);
  }

  function openCreateTask() {
    create.reset();
    setCreating(true);
  }

  useTaskWorkspaceShortcuts({
    entries,
    rows,
    getSelectedTaskId,
    scroller,
    listRef,
    dialogOpen: creating || deletion.task !== null,
    onOpenSearch: openSearch,
    onCreate: canCreate ? openCreateTask : undefined,
    onSelect: toggleDetails,
    onDelete: deletion.open,
  });

  function retry() {
    if (lists.isLoadingError) {
      void lists.refetch();
    }
    void retryItems?.();
  }

  const saveTask = useWorkspaceTaskUpdates(
    ownerId,
    requestToken,
    rows,
    taskLists,
    active?.id,
    closeDetails,
  );

  return (
    <AccountPageLayout
      {...account}
      expanded
      center={
        <TaskHeaderCenter
          searching={searchOpen}
          group={
            headings.length > 0 && (
              <TaskGroupNavigation
                key={`${taskGrouping}:${filters.listId}`}
                groups={headings}
                scroller={scroller}
                listRef={listRef}
              />
            )
          }
          search={
            <TaskSearchField
              id={searchId}
              active={searchOpen}
              inputRef={searchInputRef}
              value={search}
              onChange={changeSearch}
              onClose={closeSearch}
            />
          }
        />
      }
      actions={
        <WorkspaceControls
          {...listFilter}
          archived={filters.archived}
          onArchiveChange={filters.setArchived}
          grouping={taskGrouping}
          sorting={taskSorting}
          canCreate={canCreate}
          searchOpen={searchOpen}
          searchId={searchId}
          searchButtonRef={searchButtonRef}
          onSearchToggle={searchOpen ? closeSearch : openSearch}
          onGroupingChange={(value) =>
            changePreference({ key: "taskGrouping", value })
          }
          onSortingChange={(value) =>
            changePreference({ key: "taskSorting", value })
          }
          onCreate={openCreateTask}
        />
      }
    >
      {loading && <PageProgress />}
      <Typography
        component="h1"
        id={titleId}
        ref={titleRef}
        tabIndex={-1}
        sx={taskWorkspaceHeading}
      >
        {t("tasks.title")}
      </Typography>
      <Box sx={taskWorkspaceLayout(Boolean(currentTask))}>
        <TaskListNavigation {...account} {...listFilter} onUpdate={saveTask} />
        <Stack spacing={2} useFlexGap sx={taskListColumn}>
          <TaskFilterChip
            filter={filters.filter}
            clear={filters.clearDueFilter}
          />
          {loadError && <TaskLoadError error={loadError} retry={retry} />}
          {showEmpty && (
            <TaskEmptyState
              label={t(filtered ? "tasks.noSearchResults" : filters.emptyLabel)}
              onCreate={showEmptyCreate ? openCreateTask : undefined}
            />
          )}
          <Paper variant="outlined" hidden={!hasEntries} sx={taskListFrame}>
            <Box
              ref={setScroller}
              data-overlayscrollbars-initialize=""
              role="region"
              aria-labelledby={titleId}
              aria-keyshortcuts="ArrowUp ArrowDown Delete"
              tabIndex={0}
              sx={taskListViewport}
            >
              {scroller && hasEntries && (
                <TaskVirtualList
                  entries={entries}
                  rowTransitionDuration={taskRows.rowTransitionDuration}
                  listRef={listRef}
                  scroller={scroller}
                  showListName={!active && taskGrouping !== "list"}
                  changing={completion.isPending}
                  selectedTaskId={taskId}
                  onTaskSelect={toggleDetails}
                  onCompletionChange={completion.changeCompletion}
                  onUpdate={saveTask}
                  onDelete={deletion.open}
                />
              )}
            </Box>
            <ScrollToTopButton scroller={scroller} focusTarget={titleRef} />
          </Paper>
        </Stack>
        <TaskDetailsPanel
          ownerId={ownerId}
          requestToken={requestToken}
          task={currentTask}
          lists={taskLists}
          onClose={() => closeDetails()}
          onUpdate={saveTask}
          completionPending={completion.isPending}
          onCompletionChange={completion.changeCompletion}
        />
      </Box>
      {canCreate && !showEmptyCreate && (
        <TaskCreateFab onCreate={openCreateTask} />
      )}
      {deletion.task && (
        <DeleteTaskDialog
          title={deletion.task.title}
          saving={deletion.saving}
          onCancel={deletion.close}
          onConfirm={deletion.confirm}
        />
      )}
      {creating && (
        <CreateTaskDialog
          listId={active?.id ?? defaultList?.id ?? null}
          lists={active ? [] : taskLists}
          saving={create.isPending}
          onSave={create.mutate}
          onClose={() => setCreating(false)}
        />
      )}
    </AccountPageLayout>
  );
}
