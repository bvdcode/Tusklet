import KeyboardArrowDownRounded from "@mui/icons-material/KeyboardArrowDownRounded";
import {
  Box,
  Button,
  Fade,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TaskList } from "./tasksApi";
import type useTaskListPanel from "./useTaskListPanel";

export default function TaskHeaderCenter({
  searching,
  active,
  listPanel,
  group,
  search,
}: {
  searching: boolean;
  active?: TaskList;
  listPanel: ReturnType<typeof useTaskListPanel>;
  group: ReactNode;
  search: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const name = active?.name ?? t("tasks.allTasks");
  const count = active?.openTaskCount ?? listPanel.openTaskCount;
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const duration = useTheme().transitions.duration.shorter;
  const timeout = reducedMotion ? 0 : duration;

  return (
    <Box
      sx={{
        display: "grid",
        alignItems: "center",
        "& > *": { gridArea: "1 / 1", minWidth: 0 },
      }}
    >
      <Fade in={!searching} timeout={timeout}>
        <Box inert={searching} aria-hidden={searching}>
          {listPanel.compact ? (
            <Button
              {...listPanel.trigger}
              color="inherit"
              title={name}
              endIcon={<KeyboardArrowDownRounded />}
              sx={{
                maxWidth: "100%",
                minWidth: 0,
                minHeight: 44,
                px: 0.5,
                "& .MuiButton-endIcon": { ml: 0.25, mr: 0 },
              }}
            >
              <Typography component="span" variant="inherit" noWrap>
                {name}
              </Typography>
              {count > 0 && (
                <Typography
                  component="span"
                  variant="caption"
                  color="textSecondary"
                  sx={{
                    display: "block",
                    flexShrink: 0,
                    marginInlineStart: 0.75,
                  }}
                >
                  {count.toLocaleString(i18n.resolvedLanguage)}
                </Typography>
              )}
            </Button>
          ) : (
            group
          )}
        </Box>
      </Fade>
      <Fade in={searching} timeout={timeout} mountOnEnter unmountOnExit>
        <Box inert={!searching} aria-hidden={!searching}>
          {search}
        </Box>
      </Fade>
    </Box>
  );
}
