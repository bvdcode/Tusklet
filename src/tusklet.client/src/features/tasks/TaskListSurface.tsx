import {
  Box,
  List,
  ListItem,
  ListItemIcon,
  Paper,
  Skeleton,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  useCallback,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
} from "react";
import ScrollToTopButton from "./ScrollToTopButton";
import {
  taskListFrame,
  taskFloatingSpace,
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
  scroller,
  onScrollToTop,
  canCreate,
  children,
}: {
  ref: Ref<HTMLDivElement>;
  titleId: string;
  loading: boolean;
  hasEntries: boolean;
  scroller: HTMLElement | null;
  onScrollToTop: (reducedMotion: boolean) => void;
  canCreate: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("sm"));
  const desktop = useMediaQuery(theme.breakpoints.up("md"));
  const available = !loading && hasEntries ? scroller : null;
  const subscribe = useCallback(
    (update: () => void) => {
      if (!available) {
        return () => {};
      }
      const observer = new ResizeObserver(update);
      observer.observe(available);
      if (available.firstElementChild) {
        observer.observe(available.firstElementChild);
      }
      available.addEventListener("scroll", update, { passive: true });
      return () => {
        observer.disconnect();
        available.removeEventListener("scroll", update);
      };
    },
    [available],
  );
  const scroll = useSyncExternalStore(subscribe, () => {
    const height = available?.clientHeight;
    if (!available || !height) {
      return "short";
    }
    const threshold = height * (desktop ? 0.5 : 2);
    const content = available.firstElementChild?.clientHeight ?? 0;
    if (content - height < threshold) {
      return "short";
    }
    return available.scrollTop >= threshold ? "visible" : "ready";
  });
  const reserve = scroll !== "short" || (mobile && canCreate && hasEntries);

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
        sx={[
          taskListViewport,
          loading && { overflow: "hidden" },
          reserve && taskFloatingSpace,
        ]}
      >
        {loading ? <TaskListSkeleton /> : children}
      </Box>
      {!loading && (
        <ScrollToTopButton
          scroller={scroller}
          onScrollToTop={onScrollToTop}
          visible={scroll === "visible"}
        />
      )}
    </Paper>
  );
}
