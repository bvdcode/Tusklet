import AddRounded from "@mui/icons-material/AddRounded";
import { Fab, useMediaQuery, useTheme } from "@mui/material";
import { useTranslation } from "react-i18next";
import { taskFloatingBottom } from "./taskWorkspaceStyles";

export default function TaskCreateFab({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down("sm"));
  const edge = theme.direction === "rtl" ? "left" : "right";

  return compact ? (
    <Fab
      size="small"
      color="primary"
      aria-label={t("tasks.create")}
      aria-keyshortcuts="Control+N"
      onClick={onCreate}
      sx={{
        position: "fixed",
        insetInlineEnd: `calc(${theme.spacing(2)} + env(safe-area-inset-${edge}, 0px))`,
        bottom: taskFloatingBottom,
        zIndex: "fab",
      }}
    >
      <AddRounded />
    </Fab>
  ) : null;
}
