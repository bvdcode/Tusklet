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
} from "@mui/material";
import TaskListGlyph from "./TaskListGlyph";
import { useTranslation } from "react-i18next";
import { pageScrollSurface } from "../../shared/pageLayout";
import useRowTransitions from "../../shared/useRowTransitions";
import type { AccountPage } from "../accounts/AccountPageLayout";
import TaskListManagement from "./TaskListManagement";
import { taskListDropRow, taskSidebarActionRow } from "./taskListActionStyles";
import useTaskListDrag from "./useTaskListDrag";
import type { TaskList, UpdateTaskInput } from "./tasksApi";
import {
  taskSidebarGap,
  taskSidebarMedia,
  taskSidebarWidth,
} from "./taskWorkspaceStyles";

export default function TaskListSidebar({
  lists,
  activeId,
  detailsOpen,
  onListChange,
  onUpdate,
  session,
  user,
}: Pick<AccountPage, "session" | "user"> & {
  lists: TaskList[];
  activeId: string;
  detailsOpen: boolean;
  onListChange: (id: string) => void;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
}) {
  const { t } = useTranslation();
  const displayLists = useRowTransitions(lists, user.id);
  const drag = useTaskListDrag(
    user.id,
    session.requestToken,
    (taskId, listId) => onUpdate(taskId, { listId }),
  );

  function selectList(id: string) {
    if (id !== activeId) {
      onListChange(id);
    }
  }

  return (
    <TaskListManagement
      ownerId={user.id}
      requestToken={session.requestToken}
      lists={lists}
      editInDialog
    >
      {({ add, actionsFor, saving, actionsRoot }) => (
        <Paper
          component="nav"
          ref={actionsRoot}
          aria-label={t("taskLists.title")}
          variant="outlined"
          sx={(theme) => ({
            ...pageScrollSurface(theme),
            display: "none",
            gridColumn: 1,
            gridRow: 1,
            alignSelf: "start",
            justifySelf: "end",
            width: taskSidebarWidth,
            marginInlineEnd: taskSidebarGap,
            maxHeight: "100%",
            [taskSidebarMedia(theme, detailsOpen)]: { display: "block" },
          })}
        >
          <List component="div" dense disablePadding>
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
                      title={name}
                      onClick={() => selectList(list.id)}
                    >
                      <TaskListGlyph icon={list.icon} color={list.color} />
                      <ListItemText
                        primary={name}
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
            <Divider />
            <ListItemButton
              onClick={add}
              aria-keyshortcuts="Control+Shift+N"
              disabled={saving}
              sx={{ color: "primary.main", gap: 1 }}
            >
              <AddRounded fontSize="small" />
              <ListItemText primary={t("taskLists.add")} />
            </ListItemButton>
          </List>
        </Paper>
      )}
    </TaskListManagement>
  );
}
