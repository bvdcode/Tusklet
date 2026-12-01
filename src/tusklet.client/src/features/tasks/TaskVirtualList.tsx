import { Collapse, List, Typography, useMediaQuery } from "@mui/material";
import { OverlayScrollbars } from "overlayscrollbars";
import "overlayscrollbars/overlayscrollbars.css";
import { memo, useId, useLayoutEffect, useMemo, type Ref } from "react";
import { useTranslation } from "react-i18next";
import {
  Virtuoso,
  type Components,
  type ItemProps,
  type ListProps,
  type VirtuosoHandle,
} from "react-virtuoso";
import TaskActionsMenu from "./TaskActionsMenu";
import TaskListRow from "./TaskListRow";
import { getLocalToday } from "./taskDueDate";
import type { UpdateTaskInput } from "./tasksApi";
import type { TaskListEntry, TaskRow } from "./taskView";
import { taskSidebarMedia } from "./taskWorkspaceStyles";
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
      data-task-group={item.groupId}
      data-row-transition={item.kind === "task" ? item.transition : undefined}
      inert={item.kind === "task" && item.transition === "exit"}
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

function entryKey(_: number, entry: TaskListEntry) {
  switch (entry.kind) {
    case "heading":
      return `heading:${entry.groupId}`;
    case "task":
      return entry.task.id;
  }
}

export default memo(function TaskVirtualList({
  entries,
  rowTransitionDuration,
  listRef,
  scroller,
  showListName,
  changing,
  selectedTaskId,
  onTaskSelect,
  onCompletionChange,
  onUpdate,
  onDelete,
}: {
  entries: TaskListEntry[];
  rowTransitionDuration: number;
  listRef: Ref<VirtuosoHandle>;
  scroller: HTMLElement;
  showListName: boolean;
  changing: boolean;
  selectedTaskId: string | null;
  onTaskSelect: (id: string) => void;
  onCompletionChange: ChangeTaskCompletion;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
  onDelete: (task: TaskRow) => void;
}) {
  const titleId = useId();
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
  const today = getLocalToday();
  const sidebarVisible = useMediaQuery((theme) =>
    taskSidebarMedia(theme, selectedTaskId !== null),
  );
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
        computeItemKey={entryKey}
        increaseViewportBy={240}
        defaultItemHeight={65}
        itemContent={(_, entry) => {
          switch (entry.kind) {
            case "heading":
              return (
                <Typography
                  component="h2"
                  variant="subtitle1"
                  align="center"
                  sx={{
                    py: 1.25,
                    bgcolor: "background.default",
                    borderBlockStyle: "solid",
                    borderBlockWidth: 1,
                    borderColor: "divider",
                  }}
                >
                  {entry.title}
                </Typography>
              );
            case "task":
              return (
                <Collapse
                  in={entry.transition !== "exit"}
                  appear={entry.transition === "enter"}
                  collapsedSize={1}
                  timeout={rowTransitionDuration}
                >
                  <TaskListRow
                    task={entry.task}
                    draggable={
                      sidebarVisible &&
                      entry.task.canMove &&
                      entry.transition !== "exit"
                    }
                    divider={!entry.last}
                    selected={selectedTaskId === entry.task.id}
                    changing={changing}
                    showListName={showListName}
                    titleId={titleId}
                    date={date}
                    today={today}
                    t={t}
                    onTaskSelect={onTaskSelect}
                    onCompletionChange={onCompletionChange}
                  />
                </Collapse>
              );
          }
        }}
      />
      <TaskActionsMenu
        task={
          menuEntry && menuEntry.kind === "task" ? menuEntry.task : undefined
        }
        position={menu.target?.position}
        changing={changing}
        onClose={menu.close}
        onCompletionChange={onCompletionChange}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    </>
  );
});
