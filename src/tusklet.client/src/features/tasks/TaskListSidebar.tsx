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
import { useTranslation } from "react-i18next";
import { pageScrollSurface } from "../../shared/pageLayout";
import useRowTransitions from "../../shared/useRowTransitions";
import type { AccountPage } from "../accounts/AccountPageLayout";
import TaskListManagement from "./TaskListManagement";
import type { TaskList } from "./tasksApi";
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
  session,
  user,
}: Pick<AccountPage, "session" | "user"> & {
  lists: TaskList[];
  activeId: string;
  detailsOpen: boolean;
  onListChange: (id: string) => void;
}) {
  const { t } = useTranslation();
  const displayLists = useRowTransitions(lists, user.id);

  function selectList(id: string) {
    if (id !== activeId) {
      onListChange(id);
    }
  }

  return (
    <Paper
      component="nav"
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
      <TaskListManagement
        ownerId={user.id}
        requestToken={session.requestToken}
        lists={lists}
        editInDialog
      >
        {({ add, actionsFor, saving }) => (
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
                    secondaryAction={actionsFor(list)}
                  >
                    <ListItemButton
                      selected={activeId === list.id}
                      aria-pressed={activeId === list.id}
                      onClick={() => selectList(list.id)}
                    >
                      <ListItemText
                        primary={list.isInbox ? t("tasks.inbox") : list.name}
                        sx={{ minWidth: 0, overflowWrap: "anywhere" }}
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
              disabled={saving}
              sx={{ color: "primary.main", gap: 1 }}
            >
              <AddRounded fontSize="small" />
              <ListItemText primary={t("taskLists.add")} />
            </ListItemButton>
          </List>
        )}
      </TaskListManagement>
    </Paper>
  );
}
