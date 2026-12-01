import AddRounded from "@mui/icons-material/AddRounded";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import ArrowForwardRounded from "@mui/icons-material/ArrowForwardRounded";
import PeopleOutlineRounded from "@mui/icons-material/PeopleOutlineRounded";
import {
  Button,
  Collapse,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import TaskListGlyph from "./TaskListGlyph";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { pageScrollSurface } from "../../shared/pageLayout";
import PageProgress from "../../shared/PageProgress";
import useRowTransitions from "../../shared/useRowTransitions";
import TaskLoadError from "./TaskLoadError";
import { fromTaskWorkspace, tasksPath } from "./taskRoutes";
import { taskListActionRow, taskListDropRow } from "./taskListActionStyles";
import TaskListManagement from "./TaskListManagement";
import { readTaskLists, taskListsKey } from "./tasksApi";
import useTaskListDrag from "./useTaskListDrag";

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
  const listsKey = [...taskListsKey, ownerId];
  const lists = useQuery({
    queryKey: listsKey,
    queryFn: ({ signal }) => readTaskLists(signal),
    retry: false,
  });
  const displayLists = useRowTransitions(lists.data, ownerId);
  const drag = useTaskListDrag(ownerId, requestToken);

  function goBack() {
    if (location.state === fromTaskWorkspace) {
      void navigate(-1);
    } else {
      void navigate(tasksPath, { replace: true });
    }
  }

  return (
    <TaskListManagement
      ownerId={ownerId}
      requestToken={requestToken}
      lists={lists.data}
    >
      {({ add, actionsFor, nameForm, saving, actionsRoot }) => (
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
              disabled={lists.isPending || lists.isLoadingError || saving}
              sx={{ marginInlineStart: "auto" }}
              onClick={add}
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
          {(nameForm || displayLists.rows.length > 0) && (
            <Paper variant="outlined" sx={pageScrollSurface} ref={actionsRoot}>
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
                        data-list-action-id={list.isInbox ? undefined : list.id}
                        {...drag(list)}
                        sx={[taskListActionRow, taskListDropRow]}
                        secondaryAction={actionsFor(list)}
                      >
                        <TaskListGlyph icon={list.icon} color={list.color} />
                        <ListItemText
                          title={name}
                          primary={
                            list.taskCount
                              ? t("tasks.statusGroupTitle", {
                                  status: name,
                                  taskCount: list.taskCount,
                                })
                              : name
                          }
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
                      </ListItem>
                    </Collapse>
                  );
                })}
              </List>
              {nameForm}
            </Paper>
          )}
        </Stack>
      )}
    </TaskListManagement>
  );
}
