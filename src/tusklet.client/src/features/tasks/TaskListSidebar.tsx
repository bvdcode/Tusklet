import PeopleOutlineRounded from "@mui/icons-material/PeopleOutlineRounded";
import { Box, List, ListItemButton, ListItemText, Paper } from "@mui/material";
import { useTranslation } from "react-i18next";
import { pageScrollSurface } from "../../shared/pageLayout";
import type { TaskList } from "./tasksApi";

const sidebarWidth = "13rem";
const sidebarGap = "1rem";

export default function TaskListSidebar({
  lists,
  activeId,
  onListChange,
}: {
  lists: TaskList[];
  activeId: string;
  onListChange: (id: string) => void;
}) {
  const { t } = useTranslation();

  function selectList(id: string) {
    if (id !== activeId) {
      onListChange(id);
    }
  }

  return (
    <Box
      sx={{
        gridColumn: 1,
        gridRow: 1,
        minWidth: 0,
        minHeight: 0,
        containerType: "inline-size",
        display: { xs: "none", md: "flex" },
        alignItems: "flex-start",
        justifyContent: "flex-end",
      }}
    >
      <Paper
        component="nav"
        aria-label={t("taskLists.title")}
        variant="outlined"
        sx={(theme) => ({
          ...pageScrollSurface(theme),
          display: "none",
          width: sidebarWidth,
          marginInlineEnd: sidebarGap,
          maxHeight: "100%",
          [`@container (min-width: calc(${sidebarWidth} + ${sidebarGap}))`]: {
            display: "block",
          },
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
          {lists.map((list) => (
            <ListItemButton
              key={list.id}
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
          ))}
        </List>
      </Paper>
    </Box>
  );
}
