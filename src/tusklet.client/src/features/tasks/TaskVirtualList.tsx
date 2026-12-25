import { Collapse, List, Typography, useMediaQuery } from "@mui/material";
import { OverlayScrollbars } from "overlayscrollbars";
import "overlayscrollbars/overlayscrollbars.css";
import { memo, useLayoutEffect, useMemo, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import {
  Virtuoso,
  type Components,
  type ItemProps,
  type ListProps,
  type VirtuosoHandle,
} from "react-virtuoso";
import TaskActionsMenu from "./TaskActionsMenu";
import TaskGroupNavigation from "./TaskGroupNavigation";
import TaskListRow from "./TaskListRow";
import { useUserPreferences } from "../accounts/userPreferences";
import type { UpdateTaskInput } from "./tasksApi";
import type { TaskGroupHeading, TaskListEntry, TaskRow } from "./taskView";
import {
  taskListRowHeight,
  taskRowMotion,
  taskSidebarMedia,
} from "./taskWorkspaceStyles";
import useTaskActionsMenu from "./useTaskActionsMenu";
import type { ChangeTaskCompletion } from "./useTaskCompletion";

type ListContext = { label: string };

function TaskList({
  context,
  ...props
}: ListProps<HTMLUListElement> & { context: ListContext }) {
  return <List {...props} disablePadding aria-label={context.label} />;
}

function TaskEntry({
  item,
  children,
  style,
  "data-index": index,
  "data-item-index": itemIndex,
  "data-known-size": size,
}: ItemProps<TaskListEntry>) {
  return (
    <li
      style={style}
      data-index={index}
      data-item-index={itemIndex}
      data-known-size={size}
      data-task-group={item.transition === "exit" ? undefined : item.groupId}
      data-row-transition={item.transition}
      inert={item.transition === "exit"}
      aria-hidden={item.transition === "exit" || undefined}
      role={item.kind === "heading" ? "presentation" : undefined}
    >
      {children}
    </li>
  );
}

const components: Components<TaskListEntry, ListContext, HTMLUListElement> = {
  List: TaskList,
  Item: TaskEntry,
};

export default memo(function TaskVirtualList({
  entries,
  inlineGroups,
  rowTransitionDuration,
  listRef,
  scroller,
  showListName,
  pendingIds,
  selectedTaskId,
  onTaskSelect,
  onCompletionChange,
  onUpdate,
  onDelete,
}: {
  entries: TaskListEntry[];
  inlineGroups?: TaskGroupHeading[];
  rowTransitionDuration: number;
  listRef: RefObject<VirtuosoHandle | null>;
  scroller: HTMLElement;
  showListName: boolean;
  pendingIds: string[];
  selectedTaskId: string | null;
  onTaskSelect: (id: string) => void;
  onCompletionChange: ChangeTaskCompletion;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
  onDelete: (task: TaskRow) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const date = useMemo(
    () =>
      new Intl.DateTimeFormat(language, {
        dateStyle: "medium",
        timeZone: "UTC",
      }),
    [language],
  );
  const today = Date.parse(useUserPreferences().today);
  const sidebarVisible = useMediaQuery(taskSidebarMedia);
  const menu = useTaskActionsMenu(scroller);
  const menuEntry =
    menu.target &&
    entries.find(
      (entry) =>
        entry.kind === "task" &&
        entry.transition !== "exit" &&
        entry.task.id === menu.target?.taskId,
    );

  useLayoutEffect(() => {
    const scrollbar = OverlayScrollbars(
      {
        target: scroller,
        elements: { viewport: scroller },
        scrollbars: { slot: scroller.parentElement },
      },
      { overflow: { x: "hidden" }, scrollbars: { theme: "os-theme-tusklet" } },
    );
    return () => scrollbar.destroy();
  }, [scroller]);

  return (
    <>
      <Virtuoso
        ref={listRef}
        customScrollParent={scroller}
        data={entries}
        components={components}
        context={{ label: t("tasks.title") }}
        computeItemKey={(_, entry) => entry.id}
        increaseViewportBy={240}
        defaultItemHeight={taskListRowHeight + 1}
        itemContent={(_, entry) => (
          <Collapse
            in={entry.transition !== "exit"}
            appear={entry.transition === "enter"}
            collapsedSize={1}
            timeout={rowTransitionDuration}
            sx={taskRowMotion}
          >
            {entry.kind === "heading" ? (
              <Typography
                component="h2"
                variant="subtitle1"
                align="center"
                sx={{
                  py: inlineGroups ? 0 : 1.25,
                  bgcolor: "background.default",
                  borderBlockStyle: "solid",
                  borderBlockWidth: 1,
                  borderColor: "divider",
                }}
              >
                {inlineGroups && entry.transition !== "exit" ? (
                  <TaskGroupNavigation
                    inlineId={entry.groupId}
                    groups={inlineGroups}
                    scroller={scroller}
                    listRef={listRef}
                  />
                ) : (
                  entry.title
                )}
              </Typography>
            ) : (
              <TaskListRow
                task={entry.task}
                draggable={
                  sidebarVisible &&
                  entry.task.canMove &&
                  entry.transition !== "exit"
                }
                divider={!entry.last}
                selected={selectedTaskId === entry.task.id}
                changing={pendingIds.includes(entry.task.id)}
                showListName={showListName}
                date={date}
                today={today}
                t={t}
                onTaskSelect={onTaskSelect}
                onCompletionChange={onCompletionChange}
              />
            )}
          </Collapse>
        )}
      />
      <TaskActionsMenu
        task={
          menuEntry && menuEntry.kind === "task" ? menuEntry.task : undefined
        }
        position={menu.target?.position}
        changing={!!menu.target && pendingIds.includes(menu.target.taskId)}
        onClose={menu.close}
        onCompletionChange={onCompletionChange}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    </>
  );
});
