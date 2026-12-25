import SearchRounded from "@mui/icons-material/SearchRounded";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { VirtuosoHandle } from "react-virtuoso";
import AccountPageLayout, {
  type AccountPage,
} from "../accounts/AccountPageLayout";
import { useUserPreferences } from "../accounts/userPreferences";
import CreateTaskDialog from "./CreateTaskDialog";
import DeleteTaskDialog from "./DeleteTaskDialog";
import TaskCreateFab from "./TaskCreateFab";
import TaskDetailsPanel from "./TaskDetailsPanel";
import TaskEmptyState from "./TaskEmptyState";
import TaskLoadError from "./TaskLoadError";
import TaskFilterChip from "./TaskFilterChip";
import TaskGroupNavigation from "./TaskGroupNavigation";
import TaskHeaderCenter from "./TaskHeaderCenter";
import TaskListNavigation from "./TaskListNavigation";
import TaskListSurface from "./TaskListSurface";
import TaskSearchField from "./TaskSearchField";
import TaskVirtualList from "./TaskVirtualList";
import WorkspaceControls from "./WorkspaceControls";
import {
  taskListColumn,
  taskWorkspaceHeading,
  taskWorkspaceLayout,
} from "./taskWorkspaceStyles";
import { taskListsQuery } from "./taskLists";
import useTaskCompletion from "./useTaskCompletion";
import useTaskCreation from "./useTaskCreation";
import { scrollToFirstTask } from "./taskScroll";
import useSelectedTask from "./useSelectedTask";
import useTaskDeletion from "./useTaskDeletion";
import useTaskDetailRoute from "./useTaskDetailRoute";
import useTaskFilters from "./useTaskFilters";
import useTaskListPanel from "./useTaskListPanel";
import useTaskWorkspaceRows from "./useTaskWorkspaceRows";
import useTaskWorkspaceShortcuts from "./useTaskWorkspaceShortcuts";
import useWorkspaceTaskUpdates from "./useWorkspaceTaskUpdates";

export default function Workspace(account: AccountPage) {
  const { t } = useTranslation();
  const { preferences } = useUserPreferences();
  const { taskSorting } = preferences;
  const filters = useTaskFilters();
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
  const lists = useQuery(taskListsQuery(ownerId));
  const taskLists = lists.data ?? [];
  const taskGrouping =
    taskLists.length === 0 && preferences.taskGrouping === "list"
      ? "none"
      : preferences.taskGrouping;
  const active = taskLists.find((list) => list.id === filters.listId);
  const listPanel = useTaskListPanel(taskLists);
  const taskRows = useTaskWorkspaceRows(
    ownerId,
    lists.data,
    active,
    taskGrouping,
    {
      sorting: taskSorting,
      openTasksFirst:
        taskGrouping !== "status" && preferences.openTasksFirst === "on",
    },
    searchOpen ? search : "",
    lists.isPending,
    { ...filters, inlineGroups: listPanel.compact },
  );
  const { rows, entries, headings, loading, retryItems } = taskRows;
  const loadError = lists.isLoadingError ? lists.error : taskRows.loadError;
  const hasEntries = entries.length > 0;
  const currentTask = useSelectedTask(ownerId, taskId, taskRows);
  const listFilter = {
    lists: taskLists,
    activeId: active?.id ?? "",
    onListChange: filters.setListId,
    listPanel,
  };

  const create = useTaskCreation(ownerId, requestToken, () =>
    setCreating(false),
  );
  const completion = useTaskCompletion(ownerId, requestToken);
  const deletion = useTaskDeletion(ownerId, requestToken, closeDetails);
  const canCreate = !!lists.data && !filters.archived && !create.saving;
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
    currentTask,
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
    { rows, currentTask },
    taskLists,
    active?.id,
    closeDetails,
  );

  const controls = (
    <WorkspaceControls
      {...listFilter}
      archived={filters.archived}
      onArchiveChange={filters.setArchived}
      grouping={taskGrouping}
      sorting={taskSorting}
      canCreate={canCreate}
      onCreate={openCreateTask}
    />
  );

  return (
    <AccountPageLayout
      {...account}
      expanded
      startActions={listPanel.compact && controls}
      center={
        <TaskHeaderCenter
          searching={searchOpen}
          active={active}
          listPanel={listPanel}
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
        <>
          <IconButton
            ref={searchButtonRef}
            aria-label={t("tasks.search")}
            title={t("tasks.search")}
            aria-keyshortcuts="Control+F"
            aria-expanded={searchOpen}
            aria-controls={searchOpen ? searchId : undefined}
            color="primary"
            size={listPanel.compact ? "medium" : "small"}
            onClick={searchOpen ? closeSearch : openSearch}
          >
            <SearchRounded />
          </IconButton>
          {!listPanel.compact && controls}
        </>
      }
    >
      <Typography
        component="h1"
        id={titleId}
        ref={titleRef}
        tabIndex={-1}
        sx={taskWorkspaceHeading}
      >
        {t("tasks.title")}
      </Typography>
      <Box sx={taskWorkspaceLayout(!!currentTask, listPanel.sidebar)}>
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
          <TaskListSurface
            ref={setScroller}
            titleId={titleId}
            loading={loading && !loadError}
            hasEntries={hasEntries}
            scroller={scroller}
            onScrollToTop={(reducedMotion) => {
              titleRef.current?.focus({ preventScroll: true });
              scrollToFirstTask(listRef.current, reducedMotion);
            }}
            canCreate={!filters.archived}
          >
            {scroller && hasEntries && (
              <TaskVirtualList
                entries={entries}
                inlineGroups={listPanel.compact ? headings : undefined}
                rowTransitionDuration={taskRows.rowTransitionDuration}
                listRef={listRef}
                scroller={scroller}
                showListName={!active && taskGrouping !== "list"}
                pendingIds={completion.pendingIds}
                selectedTaskId={taskId}
                onTaskSelect={toggleDetails}
                onCompletionChange={completion.changeCompletion}
                onUpdate={saveTask}
                onDelete={deletion.open}
              />
            )}
          </TaskListSurface>
        </Stack>
        <TaskDetailsPanel
          ownerId={ownerId}
          requestToken={requestToken}
          task={currentTask}
          lists={taskLists}
          onClose={() => closeDetails()}
          onUpdate={saveTask}
          completionPending={
            !!currentTask && completion.pendingIds.includes(currentTask.id)
          }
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
          listId={active?.id ?? null}
          lists={active ? [] : taskLists}
          saving={create.saving}
          onSave={create.save}
          onClose={() => setCreating(false)}
        />
      )}
    </AccountPageLayout>
  );
}
