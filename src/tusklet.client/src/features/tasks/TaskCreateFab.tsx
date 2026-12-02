import AddRounded from "@mui/icons-material/AddRounded";
import { Fab, useMediaQuery, useTheme } from "@mui/material";
import { useTranslation } from "react-i18next";
import { taskFloatingBottom } from "./taskWorkspaceStyles";

export default function TaskCreateFab({
  centered = false,
  onCreate,
}: {
  centered?: boolean;
  onCreate: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down("sm"));
  const edge = theme.direction === "rtl" ? "left" : "right";

  return centered || compact ? (
    <Fab
      size={centered ? "large" : "small"}
      color="primary"
      aria-label={t("tasks.create")}
      aria-keyshortcuts="Control+N"
      onClick={onCreate}
      sx={
        centered
          ? { width: theme.spacing(8), height: theme.spacing(8) }
          : {
              position: "fixed",
              insetInlineEnd: `calc(${theme.spacing(2)} + env(safe-area-inset-${edge}, 0px))`,
              bottom: taskFloatingBottom,
              zIndex: "fab",
            }
      }
    >
      <AddRounded fontSize={centered ? "large" : "medium"} />
    </Fab>
  ) : null;
}
