import AddRounded from "@mui/icons-material/AddRounded";
import PeopleOutlineRounded from "@mui/icons-material/PeopleOutlineRounded";
import {
  Collapse,
  Divider,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Paper,
  Popover,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import type { PopoverProps } from "@mui/material/Popover";
import TaskListGlyph from "./TaskListGlyph";
import { useTranslation } from "react-i18next";
import { pageScrollSurface } from "../../shared/pageLayout";
import useRowTransitions from "../../shared/useRowTransitions";
import type { AccountPage } from "../accounts/AccountPageLayout";
import TaskListManagement from "./TaskListManagement";
import { taskListDropRow, taskSidebarActionRow } from "./taskListActionStyles";
import useTaskListDrag from "./useTaskListDrag";
import type useTaskListPanel from "./useTaskListPanel";
import type { TaskList, UpdateTaskInput } from "./tasksApi";
import { taskSidebarGap, taskSidebarWidth } from "./taskWorkspaceStyles";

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
  const { t } = useTranslation();
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down("sm"));
  const { anchor, id, setAnchor, sidebar } = listPanel;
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
  const displayLists = useRowTransitions(lists, user.id);
  const drag = useTaskListDrag(
    user.id,
    session.requestToken,
    (taskId, listId) => onUpdate(taskId, { listId }),
  );

  function selectList(id: string) {
    setAnchor(null);
    if (id !== activeId) {
      onListChange(id);
    }
  }

  return (
    <TaskListManagement
      ownerId={user.id}
      requestToken={session.requestToken}
      lists={lists}
    >
      {({ add, actionsFor, saving, actionsRoot }) => {
        const content = (
          <>
            <List
              component="div"
              ref={actionsRoot}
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
              </ListItemButton>
              {displayLists.rows.map((list) => {
                const transition = displayLists.transitions.get(list.id);
                const name = list.isInbox ? t("tasks.inbox") : list.name;
                const label = list.taskCount
                  ? t("tasks.statusGroupTitle", {
                      status: name,
                      taskCount: list.taskCount,
                    })
                  : name;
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
                      data-list-action-id={list.isInbox ? undefined : list.id}
                      {...drag(list)}
                      sx={[
                        taskListDropRow,
                        !list.isInbox && taskSidebarActionRow,
                      ]}
                      secondaryAction={actionsFor(list)}
                    >
                      <ListItemButton
                        selected={activeId === list.id}
                        aria-pressed={activeId === list.id}
                        title={label}
                        onClick={() => selectList(list.id)}
                      >
                        <TaskListGlyph icon={list.icon} color={list.color} />
                        <ListItemText
                          primary={label}
                          slotProps={{ primary: { noWrap: true } }}
                          sx={{ minWidth: 0 }}
                        />
                        {list.isShared && (
                          <PeopleOutlineRounded
                            fontSize="small"
                            titleAccess={t("sharing.shared")}
                            sx={{ marginInlineStart: 1, flexShrink: 0 }}
                          />
                        )}
                      </ListItemButton>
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
            onClose={() => setAnchor(null)}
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
