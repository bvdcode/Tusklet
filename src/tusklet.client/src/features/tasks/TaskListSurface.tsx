import {
  Box,
  List,
  ListItem,
  ListItemIcon,
  Paper,
  Skeleton,
} from "@mui/material";
import type { ReactNode, Ref } from "react";
import {
  taskListFrame,
  taskListRowContent,
  taskListRowIcon,
  taskListViewport,
} from "./taskWorkspaceStyles";

const titleWidths = ["58%", "72%", "48%", "63%", "76%", "53%"];

function TaskListSkeleton() {
  return (
    <List aria-hidden="true" disablePadding>
      {titleWidths.map((width, index) => (
        <ListItem
          key={width}
          disablePadding
          divider={index < titleWidths.length - 1}
        >
          <ListItemIcon sx={taskListRowIcon}>
            <Skeleton
              variant="circular"
              animation={false}
              width={16}
              height={16}
            />
          </ListItemIcon>
          <Box
            sx={{ ...taskListRowContent, flexGrow: 1, alignItems: "center" }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Skeleton
                animation={false}
                width={width}
                sx={{ typography: "body1" }}
              />
              <Skeleton
                animation={false}
                width="42%"
                sx={{
                  typography: "body2",
                  display: { xs: "none", sm: "block" },
                }}
              />
            </Box>
            <Skeleton
              animation={false}
              sx={{ typography: "body2", width: { xs: "4rem", sm: "5rem" } }}
            />
          </Box>
        </ListItem>
      ))}
    </List>
  );
}

export default function TaskListSurface({
  ref,
  titleId,
  loading,
  hasEntries,
  scrollButton,
  children,
}: {
  ref: Ref<HTMLDivElement>;
  titleId: string;
  loading: boolean;
  hasEntries: boolean;
  scrollButton: ReactNode;
  children: ReactNode;
}) {
  return (
    <Paper
      variant="outlined"
      hidden={!loading && !hasEntries}
      sx={taskListFrame}
    >
      <Box
        ref={ref}
        data-overlayscrollbars-initialize=""
        role="region"
        aria-labelledby={titleId}
        aria-busy={loading}
        aria-keyshortcuts="ArrowUp ArrowDown Delete"
        tabIndex={hasEntries ? 0 : undefined}
        sx={
          loading
            ? [taskListViewport, { overflow: "hidden" }]
            : taskListViewport
        }
      >
        {loading ? <TaskListSkeleton /> : children}
      </Box>
      {!loading && scrollButton}
    </Paper>
  );
}
