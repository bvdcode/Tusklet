import AddRounded from "@mui/icons-material/AddRounded";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import ArrowForwardRounded from "@mui/icons-material/ArrowForwardRounded";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import {
  Button,
  Collapse,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { pageScrollSurface } from "../../shared/pageLayout";
import PageProgress from "../../shared/PageProgress";
import useRowTransitions from "../../shared/useRowTransitions";
import DeleteTaskListDialog from "./DeleteTaskListDialog";
import TaskListNameForm from "./TaskListNameForm";
import TaskLoadError from "./TaskLoadError";
import { fromTaskWorkspace, tasksPath } from "./taskRoutes";
import {
  createTaskList,
  deleteTaskList,
  readTaskLists,
  renameTaskList,
  taskItemsKey,
  taskListsKey,
  type TaskList,
} from "./tasksApi";
import useTaskRequest from "./useTaskRequest";

export default function TaskListsPage({
  ownerId,
  requestToken,
}: {
  ownerId: string;
  requestToken: string;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const BackIcon =
    theme.direction === "rtl" ? ArrowForwardRounded : ArrowBackRounded;
  const navigate = useNavigate();
  const location = useLocation();
  const menuId = useId();
  const client = useQueryClient();
  const request = useTaskRequest(requestToken);
  const [menu, setMenu] = useState<{
    anchor: HTMLElement;
    list: TaskList;
  } | null>(null);
  const [editing, setEditing] = useState<{ list: TaskList | null } | null>(
    null,
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const listsKey = [...taskListsKey, ownerId];
  const lists = useQuery({
    queryKey: listsKey,
    queryFn: ({ signal }) => readTaskLists(signal),
    retry: false,
  });
  const deleting = lists.data?.find((list) => list.id === deletingId);
  const displayLists = useRowTransitions(lists.data, ownerId);

  function refreshLists() {
    return client.invalidateQueries({ queryKey: listsKey });
  }

  const save = useMutation({
    meta: { errorTitle: "taskLists.saveError" },
    mutationFn: async ({
      list,
      name,
    }: {
      list: TaskList | null;
      name: string;
    }) => {
      if (list) {
        await renameTaskList(list.id, name, request());
      } else {
        await createTaskList(name, request());
      }
    },
    onSuccess: async () => {
      setEditing(null);
      await refreshLists();
    },
  });
  const remove = useMutation({
    meta: { errorTitle: "taskLists.deleteError" },
    mutationFn: ({ id, destination }: { id: string; destination: string }) =>
      deleteTaskList(id, destination, request()),
    onSuccess: async () => {
      setDeletingId(null);
      await Promise.all([
        refreshLists(),
        client.invalidateQueries({ queryKey: [...taskItemsKey, ownerId] }),
      ]);
    },
    onError: refreshLists,
  });

  function goBack() {
    if (location.state === fromTaskWorkspace) {
      void navigate(-1);
    } else {
      void navigate(tasksPath, { replace: true });
    }
  }

  return (
    <Stack spacing={1.5} sx={{ flex: 1, minHeight: 0 }}>
      <Stack
        direction="row"
        spacing={0.5}
        useFlexGap
        sx={{ alignItems: "center", flexWrap: "wrap" }}
      >
        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
          <IconButton aria-label={t("common.back")} onClick={goBack}>
            <BackIcon fontSize="small" />
          </IconButton>
          <Typography component="h1" variant="h6">
            {t("taskLists.title")}
          </Typography>
        </Stack>
        <Button
          startIcon={<AddRounded />}
          disabled={lists.isPending || lists.isLoadingError || save.isPending}
          sx={{ marginInlineStart: "auto" }}
          onClick={() => setEditing({ list: null })}
        >
          {t("taskLists.add")}
        </Button>
      </Stack>
      {lists.isLoadingError && (
        <TaskLoadError
          error={lists.error}
          title={t("taskLists.loadError")}
          retry={() => void lists.refetch()}
        />
      )}
      {lists.isPending && <PageProgress />}
      {(editing || displayLists.rows.length > 0) && (
        <Paper variant="outlined" sx={pageScrollSurface}>
          <List disablePadding aria-label={t("taskLists.title")}>
            {displayLists.rows.map((list, index, items) => {
              const name = list.isInbox ? t("tasks.inbox") : list.name;
              const transition = displayLists.transitions.get(list.id);
              return (
                <Collapse
                  component="li"
                  key={list.id}
                  in={transition !== "exit"}
                  appear={transition === "enter"}
                  timeout={displayLists.duration}
                  inert={transition === "exit"}
                  data-row-transition={transition}
                >
                  <ListItem
                    component="div"
                    divider={index + 1 < items.length}
                    secondaryAction={
                      !list.isInbox && (
                        <IconButton
                          size="small"
                          aria-label={t("taskLists.actions", { name })}
                          aria-haspopup="menu"
                          aria-controls={
                            menu?.list.id === list.id ? menuId : undefined
                          }
                          aria-expanded={menu?.list.id === list.id}
                          disabled={save.isPending || remove.isPending}
                          onClick={(event) =>
                            setMenu({ anchor: event.currentTarget, list })
                          }
                        >
                          <MoreHorizRounded fontSize="small" />
                        </IconButton>
                      )
                    }
                  >
                    <ListItemText
                      primary={
                        list.taskCount
                          ? t("tasks.statusGroupTitle", {
                              status: name,
                              taskCount: list.taskCount,
                            })
                          : name
                      }
                      sx={{ minWidth: 0, overflowWrap: "anywhere" }}
                    />
                  </ListItem>
                </Collapse>
              );
            })}
          </List>
          {editing && (
            <TaskListNameForm
              key={editing.list?.id ?? "new"}
              initialName={editing.list?.name ?? ""}
              creating={editing.list === null}
              saving={save.isPending}
              onCancel={() => setEditing(null)}
              onSave={(name) => save.mutate({ list: editing.list, name })}
            />
          )}
        </Paper>
      )}
      <Menu
        anchorEl={menu?.anchor}
        open={menu !== null}
        onClose={() => setMenu(null)}
        slotProps={{ list: { id: menuId } }}
      >
        <MenuItem
          onClick={() => {
            if (menu) {
              setEditing({ list: menu.list });
            }
            setMenu(null);
          }}
        >
          {t("taskLists.rename")}
        </MenuItem>
        <MenuItem
          sx={{ color: "error.main" }}
          onClick={() => {
            if (menu) {
              setDeletingId(menu.list.id);
            }
            setMenu(null);
          }}
        >
          {t("tasks.deleteAction")}
        </MenuItem>
      </Menu>
      {deleting && lists.data && (
        <DeleteTaskListDialog
          key={deleting.id}
          list={deleting}
          destinations={lists.data.filter((list) => list.id !== deleting.id)}
          saving={remove.isPending}
          onCancel={() => setDeletingId(null)}
          onDelete={(destination) =>
            remove.mutate({ id: deleting.id, destination })
          }
        />
      )}
    </Stack>
  );
}
