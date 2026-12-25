import AddRounded from "@mui/icons-material/AddRounded";
import {
  Collapse,
  Divider,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Paper,
  Popover,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import type { PopoverProps } from "@mui/material/Popover";
import { useEffect, useRef, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { pageScrollSurface } from "../../shared/pageLayout";
import useRowTransitions from "../../shared/useRowTransitions";
import type { AccountPage } from "../accounts/AccountPageLayout";
import TaskListEntryButton from "./TaskListEntryButton";
import TaskListManagement from "./TaskListManagement";
import {
  taskListCount,
  taskListDropRow,
  taskSidebarActionRow,
} from "./taskListActionStyles";
import useTaskListDrag from "./useTaskListDrag";
import type useTaskListPanel from "./useTaskListPanel";
import type { TaskList, UpdateTaskInput } from "./tasksApi";
import { taskSidebarGap, taskSidebarWidth } from "./taskWorkspaceStyles";

const doubleClickWindow = 400;

export default function TaskListNavigation({
  lists,
  activeId,
  listPanel,
  onListChange,
  onUpdate,
  session,
  user,
}: Pick<AccountPage, "session" | "user"> & {
  lists: TaskList[];
  activeId: string;
  listPanel: ReturnType<typeof useTaskListPanel>;
  onListChange: (id: string) => void;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { anchor, compact, id, openTaskCount, sidebar } = listPanel;
  const dismissTimer = useRef<number | undefined>(undefined);
  const header = anchor?.closest("header");
  const panelAnchor: PopoverProps["anchorEl"] =
    anchor && header && !compact
      ? {
          nodeType: 1,
          getBoundingClientRect: () => {
            const { x, width } = anchor.getBoundingClientRect();
            return new DOMRect(x, header.getBoundingClientRect().bottom, width);
          },
        }
      : header;
  const edge = theme.direction === "rtl" ? "left" : "right";
  const alignment = compact ? "center" : edge;
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const displayLists = useRowTransitions(
    lists,
    user.id,
    reducedMotion ? 0 : theme.transitions.duration.shorter,
  );
  const drag = useTaskListDrag(
    user.id,
    session.requestToken,
    (taskId, listId) => onUpdate(taskId, { listId }),
  );

  useEffect(() => () => window.clearTimeout(dismissTimer.current), []);

  function cancelDismissal() {
    window.clearTimeout(dismissTimer.current);
  }

  function closePanel() {
    cancelDismissal();
    listPanel.close();
  }

  function selectList(id: string, close = true) {
    if (id !== activeId) {
      onListChange(id);
    }
    if (close) {
      closePanel();
    }
  }

  function selectNamedList(event: MouseEvent<HTMLDivElement>, list: TaskList) {
    const click = event.nativeEvent;
    if (
      !sidebar &&
      !list.isMember &&
      click instanceof PointerEvent &&
      click.pointerType === "mouse"
    ) {
      selectList(list.id, false);
      cancelDismissal();
      dismissTimer.current = window.setTimeout(closePanel, doubleClickWindow);
    } else {
      selectList(list.id);
    }
  }

  return (
    <TaskListManagement
      ownerId={user.id}
      requestToken={session.requestToken}
      lists={lists}
      creating={listPanel.creating}
      setCreating={listPanel.setCreating}
    >
      {({
        add,
        actionsFor,
        saving,
        actionsRoot,
        editingId,
        share,
        rename,
        cancelRename,
        saveName,
      }) => {
        if (!compact && displayLists.rows.length === 0) {
          return null;
        }
        const content = (
          <>
            <List
              component="div"
              ref={actionsRoot}
              onPointerDownCapture={cancelDismissal}
              dense
              disablePadding
              sx={pageScrollSurface}
            >
              <ListItemButton
                divider={lists.length > 0}
                selected={activeId === ""}
                aria-pressed={activeId === ""}
                onClick={() => selectList("")}
              >
                <ListItemText primary={t("tasks.allTasks")} />
                {openTaskCount > 0 && (
                  <Typography
                    component="span"
                    variant="caption"
                    color="textSecondary"
                    sx={taskListCount}
                  >
                    {openTaskCount.toLocaleString(i18n.resolvedLanguage)}
                  </Typography>
                )}
              </ListItemButton>
              {displayLists.rows.map((list) => {
                const transition = displayLists.transitions.get(list.id);
                const editing = editingId === list.id;
                return (
                  <Collapse
                    key={list.id}
                    in={transition !== "exit"}
                    appear={transition === "enter"}
                    timeout={displayLists.duration}
                    inert={transition === "exit"}
                  >
                    <ListItem
                      component="div"
                      disablePadding
                      data-list-action-id={editing ? undefined : list.id}
                      {...(!editing && drag(list))}
                      sx={[taskListDropRow, taskSidebarActionRow]}
                      secondaryAction={actionsFor(list)}
                    >
                      <TaskListEntryButton
                        list={list}
                        selected={activeId === list.id}
                        editing={editing}
                        saving={saving}
                        onSelect={(event) => selectNamedList(event, list)}
                        onShare={() => share(list)}
                        onRename={() => {
                          cancelDismissal();
                          rename(list);
                        }}
                        onSave={(name) => saveName(list.id, name)}
                        onCancel={cancelRename}
                      />
                    </ListItem>
                  </Collapse>
                );
              })}
            </List>
            <Divider />
            <ListItemButton
              dense
              onClick={add}
              aria-keyshortcuts="Control+Shift+N"
              disabled={saving}
              sx={{ color: "primary.main", gap: 1, flexShrink: 0 }}
            >
              <AddRounded fontSize="small" />
              <ListItemText primary={t("taskLists.add")} />
            </ListItemButton>
          </>
        );

        if (sidebar) {
          return (
            <Paper
              component="nav"
              aria-label={t("taskLists.title")}
              variant="outlined"
              sx={{
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                gridColumn: 1,
                gridRow: 1,
                alignSelf: "start",
                justifySelf: "end",
                width: taskSidebarWidth,
                marginInlineEnd: taskSidebarGap,
                maxHeight: "100%",
              }}
            >
              {content}
            </Paper>
          );
        }

        return (
          <Popover
            open={anchor !== null}
            anchorEl={panelAnchor}
            anchorOrigin={{ vertical: "bottom", horizontal: alignment }}
            transformOrigin={{ vertical: "top", horizontal: alignment }}
            marginThreshold={compact ? 0 : undefined}
            elevation={0}
            onClose={() => {
              if (!saving) {
                closePanel();
                cancelRename();
              }
            }}
            slotProps={{
              paper: {
                id,
                role: "dialog",
                "aria-label": t("taskLists.title"),
                variant: compact ? "elevation" : "outlined",
                sx: {
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden",
                  width: { xs: "100%", sm: taskSidebarWidth },
                  maxWidth: { xs: "100%" },
                  maxHeight: "min(65%, 35rem)",
                  mt: { sm: 0.75 },
                  ...(compact && { borderBottom: 1, borderColor: "divider" }),
                },
              },
            }}
          >
            {content}
          </Popover>
        );
      }}
    </TaskListManagement>
  );
}
